import { BadRequestException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { ReviewPhotoDto } from './moderation.dto';

@Injectable()
export class ModerationService {
  private readonly s3?: S3Client;
  private readonly bucket?: string;

  constructor(@Inject(PG_POOL) private readonly db: Pool, config: ConfigService) {
    this.bucket = config.get<string>('S3_MEDIA_BUCKET');
    const region = config.get<string>('AWS_REGION');
    if (this.bucket && region) this.s3 = new S3Client({ region });
  }

  async pendingPhotos() {
    const result = await this.db.query(
      `SELECT ph.id AS "photoId", ph.user_id AS "userId", p.display_name AS "displayName",
              ph.content_type AS "contentType", ph.byte_size AS "byteSize", ph.created_at AS "createdAt",
              ph.uploaded_at AS "uploadedAt", ph.object_key AS "objectKey"
       FROM profile_photos ph
       JOIN user_profiles p ON p.user_id = ph.user_id
       WHERE ph.moderation_status = 'pending' AND ph.uploaded_at IS NOT NULL
       ORDER BY ph.uploaded_at ASC LIMIT 100`,
    );
    if (!result.rows.length) return { items: [] };
    if (!this.s3 || !this.bucket) throw new ServiceUnavailableException('Photo storage is not configured');
    const items = await Promise.all(result.rows.map(async (row) => {
      const previewUrl = await getSignedUrl(
        this.s3!,
        new GetObjectCommand({ Bucket: this.bucket!, Key: row.objectKey }),
        { expiresIn: 120 },
      );
      const { objectKey: _objectKey, ...safe } = row;
      return { ...safe, previewUrl, previewExpiresInSeconds: 120 };
    }));
    return { items: items };
  }

  async reviewPhoto(staffUserId: string, dto: ReviewPhotoDto) {
    if (dto.decision === 'rejected' && !dto.reason?.trim()) {
      throw new BadRequestException('A reason is required when rejecting a photo');
    }
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT id, user_id FROM profile_photos
         WHERE id = $1 AND moderation_status = 'pending' AND uploaded_at IS NOT NULL
           AND user_id <> $2
         FOR UPDATE`,
        [dto.photoId, staffUserId],
      );
      const photo = found.rows[0];
      if (!photo) throw new NotFoundException('Pending uploaded photo not found');
      await client.query(
        `UPDATE profile_photos
         SET moderation_status = $2, moderation_reviewed_at = now(),
             moderation_reviewer_id = $3, moderation_reason = $4
         WHERE id = $1`,
        [dto.photoId, dto.decision, staffUserId, dto.reason?.trim() || null],
      );
      await client.query(
        `INSERT INTO moderation_events (staff_user_id, subject_user_id, photo_id, action, reason)
         VALUES ($1, $2, $3, $4, $5)`,
        [staffUserId, photo.user_id, dto.photoId, dto.decision === 'approved' ? 'photo_approved' : 'photo_rejected', dto.reason?.trim() || null],
      );
      await client.query('COMMIT');
      return { photoId: dto.photoId, decision: dto.decision };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
