import { BadRequestException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Pool } from 'pg';
import sharp = require('sharp');
import { PG_POOL } from '../database/database.module';
import { PhotoUploadDto } from './media.dto';

@Injectable()
export class MediaService {
  private readonly s3?: S3Client;
  private readonly bucket?: string;

  constructor(
    @Inject(PG_POOL) private readonly db: Pool,
    config: ConfigService,
  ) {
    this.bucket = config.get<string>('S3_MEDIA_BUCKET');
    const region = config.get<string>('AWS_REGION');
    if (this.bucket && region) this.s3 = new S3Client({ region });
  }

  async createPhotoUpload(userId: string, dto: PhotoUploadDto) {
    if (!this.s3 || !this.bucket) {
      throw new ServiceUnavailableException('Photo storage is not configured');
    }
    const extension = dto.contentType === 'image/jpeg' ? 'jpg' : dto.contentType === 'image/png' ? 'png' : 'webp';
    const objectKey = `profile-uploads/${userId}/${randomUUID()}.${extension}`;
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: dto.contentType,
      ContentLength: dto.byteSize,
      Metadata: { owner: userId },
    });
    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: 300 });
    const client = await this.db.connect();
    let photoId: string;
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM app_users WHERE id = $1 FOR UPDATE', [userId]);
      const count = await client.query(
        'SELECT count(*)::int AS total FROM profile_photos WHERE user_id = $1',
        [userId],
      );
      if (count.rows[0].total >= 6) {
        throw new BadRequestException('You can have up to six profile photos. Delete a photo before adding another.');
      }
      const inserted = await client.query(
        'INSERT INTO profile_photos (user_id, object_key, content_type, byte_size) VALUES ($1, $2, $3, $4) RETURNING id',
        [userId, objectKey, dto.contentType, dto.byteSize],
      );
      photoId = inserted.rows[0].id;
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return { photoId, uploadUrl, method: 'PUT', requiredHeaders: { 'Content-Type': dto.contentType }, expiresInSeconds: 300, moderationStatus: 'pending' };
  }
  async createApprovedPhotoUrls(photoIds: string[]) {
    if (!photoIds.length || !this.s3 || !this.bucket) return new Map<string, string>();

    const approved = await this.db.query(
      `SELECT id, object_key FROM profile_photos
       WHERE id = ANY($1::uuid[])
         AND moderation_status = 'approved'
         AND uploaded_at IS NOT NULL`,
      [photoIds],
    );
    const entries = await Promise.all(
      approved.rows.map(async (photo) => {
        const url = await getSignedUrl(
          this.s3!,
          new GetObjectCommand({ Bucket: this.bucket, Key: photo.object_key }),
          { expiresIn: 300 },
        );
        return [photo.id as string, url] as const;
      }),
    );
    return new Map(entries);
  }

  async finalizePhotoUpload(userId: string, photoId: string) {
    if (!this.s3 || !this.bucket) {
      throw new ServiceUnavailableException('Photo storage is not configured');
    }
    const photoResult = await this.db.query(
      `SELECT id, object_key, content_type, byte_size, uploaded_at, moderation_status
       FROM profile_photos WHERE id = $1 AND user_id = $2`,
      [photoId, userId],
    );
    const photo = photoResult.rows[0];
    if (!photo) throw new NotFoundException('Photo upload not found');
    if (photo.uploaded_at) {
      return { photoId, uploaded: true, moderationStatus: photo.moderation_status };
    }

    let head;
    try {
      head = await this.s3.send(new HeadObjectCommand({
        Bucket: this.bucket,
        Key: photo.object_key,
      }));
    } catch {
      throw new BadRequestException('Photo has not been uploaded to storage');
    }
    if (
      head.ContentLength !== photo.byte_size ||
      head.ContentType !== photo.content_type ||
      head.Metadata?.owner !== userId
    ) {
      throw new BadRequestException('Uploaded photo metadata does not match the authorized upload');
    }

    let sanitized: Buffer;
    try {
      const source = await this.s3.send(new GetObjectCommand({
        Bucket: this.bucket,
        Key: photo.object_key,
      }));
      if (!source.Body) throw new Error('Missing object body');
      const original = Buffer.from(await source.Body.transformToByteArray());
      const expectedFormat = photo.content_type === 'image/jpeg'
        ? 'jpeg'
        : photo.content_type === 'image/png' ? 'png' : 'webp';
      const metadata = await sharp(original, {
        failOn: 'error',
        limitInputPixels: 40_000_000,
      }).metadata();
      if (
        metadata.format !== expectedFormat ||
        !metadata.width ||
        !metadata.height ||
        metadata.width < 300 ||
        metadata.height < 300
      ) {
        throw new Error('Unsupported or undersized image');
      }
      sanitized = await sharp(original, {
        failOn: 'error',
        limitInputPixels: 40_000_000,
      })
        .rotate()
        .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 84, effort: 4 })
        .toBuffer();
      if (sanitized.length > 10 * 1024 * 1024) {
        throw new Error('Sanitized image exceeds the allowed size');
      }
    } catch {
      throw new BadRequestException('The uploaded file is not a valid supported image');
    }

    const cleanKey = `profile-photos/${userId}/${randomUUID()}.webp`;
    await this.s3.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: cleanKey,
      Body: sanitized,
      ContentType: 'image/webp',
      ContentLength: sanitized.length,
      Metadata: { owner: userId },
      CacheControl: 'private, max-age=0, no-store',
    }));

    let updated;
    try {
      updated = await this.db.query(
        `UPDATE profile_photos
         SET object_key = $3, content_type = 'image/webp',
             byte_size = $4, uploaded_at = now()
         WHERE id = $1 AND user_id = $2 AND uploaded_at IS NULL
         RETURNING id`,
        [photoId, userId, cleanKey, sanitized.length],
      );
    } catch (error) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: cleanKey })).catch(() => undefined);
      throw error;
    }
    if (!updated.rows[0]) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: cleanKey }));
      return { photoId, uploaded: true, moderationStatus: 'pending' };
    }
    try {
      await this.s3.send(new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: photo.object_key,
      }));
    } catch {
      await this.db.query(
        `INSERT INTO media_cleanup_jobs (object_key, reason)
         VALUES ($1, 'photo_upload_sanitization')
         ON CONFLICT (object_key) DO NOTHING`,
        [photo.object_key],
      );
    }
    return { photoId, uploaded: true, moderationStatus: 'pending', sanitized: true };
  }


  async listMyPhotos(userId: string) {
    const result = await this.db.query(
      `SELECT id, moderation_status AS "moderationStatus",
              is_primary AS "isPrimary", created_at AS "createdAt",
              uploaded_at AS "uploadedAt"
       FROM profile_photos
       WHERE user_id = $1
       ORDER BY is_primary DESC, created_at ASC`,
      [userId],
    );
    const approvedIds = result.rows
      .filter((photo) => photo.moderationStatus === 'approved' && photo.uploadedAt)
      .map((photo) => photo.id as string);
    const urls = await this.createApprovedPhotoUrls(approvedIds);
    return {
      items: result.rows.map((photo) => ({
        ...photo,
        imageUrl: urls.get(photo.id) ?? null,
      })),
    };
  }

  async setPrimaryPhoto(userId: string, photoId: string) {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM app_users WHERE id = $1 FOR UPDATE', [userId]);
      const found = await client.query(
        `SELECT id FROM profile_photos
         WHERE id = $1 AND user_id = $2
           AND moderation_status = 'approved' AND uploaded_at IS NOT NULL
         FOR UPDATE`,
        [photoId, userId],
      );
      if (!found.rows[0]) throw new NotFoundException('Approved uploaded photo not found');
      await client.query(
        'UPDATE profile_photos SET is_primary = false WHERE user_id = $1 AND is_primary = true',
        [userId],
      );
      await client.query(
        'UPDATE profile_photos SET is_primary = true WHERE id = $1 AND user_id = $2',
        [photoId, userId],
      );
      await client.query('COMMIT');
      return { photoId, isPrimary: true };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async processCleanupJobs(batchSize = 20) {
    if (!this.s3 || !this.bucket) return { processed: 0, failed: 0, skipped: true };
    const client = await this.db.connect();
    let processed = 0;
    let failed = 0;
    try {
      await client.query('BEGIN');
      const jobs = await client.query(
        `SELECT id, object_key FROM media_cleanup_jobs
         WHERE processed_at IS NULL
         ORDER BY created_at ASC
         FOR UPDATE SKIP LOCKED
         LIMIT $1`,
        [Math.min(Math.max(batchSize, 1), 100)],
      );
      for (const job of jobs.rows) {
        try {
          await this.s3.send(new DeleteObjectCommand({
            Bucket: this.bucket,
            Key: job.object_key,
          }));
          await client.query(
            `UPDATE media_cleanup_jobs
             SET attempts = attempts + 1, processed_at = now(), last_error = NULL
             WHERE id = $1`,
            [job.id],
          );
          processed += 1;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Object deletion failed';
          await client.query(
            `UPDATE media_cleanup_jobs
             SET attempts = attempts + 1, last_error = $2
             WHERE id = $1`,
            [job.id, message.slice(0, 500)],
          );
          failed += 1;
        }
      }
      await client.query('COMMIT');
      return { processed, failed, skipped: false };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async deletePhoto(userId: string, photoId: string) {
    const client = await this.db.connect();
    let objectKey: string | undefined;
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM app_users WHERE id = $1 FOR UPDATE', [userId]);
      const found = await client.query(
        `SELECT object_key, is_primary AS "isPrimary" FROM profile_photos
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [photoId, userId],
      );
      if (!found.rows[0]) throw new NotFoundException('Photo not found');
      objectKey = found.rows[0].object_key as string;
      await client.query('DELETE FROM profile_photos WHERE id = $1 AND user_id = $2', [photoId, userId]);
      if (found.rows[0].isPrimary) {
        await client.query(
          `UPDATE profile_photos
           SET is_primary = true
           WHERE id = (
             SELECT id FROM profile_photos
             WHERE user_id = $1 AND moderation_status = 'approved'
               AND uploaded_at IS NOT NULL
             ORDER BY created_at ASC LIMIT 1
           )`,
          [userId],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    if (objectKey && this.s3 && this.bucket) {
      try {
        await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey }));
      } catch {
        await this.db.query(
          `INSERT INTO media_cleanup_jobs (object_key, reason)
           VALUES ($1, 'profile_photo_deleted')
           ON CONFLICT (object_key) DO NOTHING`,
          [objectKey],
        );
      }
    }
    return { photoId, deleted: true };
  }

}
