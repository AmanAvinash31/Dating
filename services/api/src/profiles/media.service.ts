import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Pool } from 'pg';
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
    await this.db.query(
      'INSERT INTO profile_photos (user_id, object_key, content_type, byte_size) VALUES ($1, $2, $3, $4)',
      [userId, objectKey, dto.contentType, dto.byteSize],
    );
    return { uploadUrl, method: 'PUT', requiredHeaders: { 'Content-Type': dto.contentType }, expiresInSeconds: 300, moderationStatus: 'pending' };
  }
}
