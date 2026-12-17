import { BadRequestException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { ReviewPhotoDto, ReviewUserReportDto, ReviewRiskCaseDto, ReviewTrustRiskCaseDto } from './moderation.dto';

@Injectable()
export class ModerationService {
  private readonly s3?: S3Client;
  private readonly bucket?: string;

  constructor(@Inject(PG_POOL) private readonly db: Pool, config: ConfigService) {
    this.bucket = config.get<string>('S3_MEDIA_BUCKET');
    const region = config.get<string>('AWS_REGION');
    if (this.bucket && region) this.s3 = new S3Client({ region });
  }

  async openRiskCases() {
    const result = await this.db.query(
      `SELECT c.id AS "caseId", c.user_id AS "userId",
              p.display_name AS "displayName", c.risk_score AS "riskScore",
              c.signal_summary AS "signalSummary", c.status,
              c.first_seen_at AS "firstSeenAt", c.last_seen_at AS "lastSeenAt",
              u.trust_review_status AS "trustReviewStatus"
       FROM trust_risk_cases c
       JOIN app_users u ON u.id = c.user_id
       LEFT JOIN user_profiles p ON p.user_id = c.user_id
       WHERE c.status IN ('open', 'investigating')
       ORDER BY c.risk_score DESC, c.last_seen_at DESC
       LIMIT 100`,
    );
    return { items: result.rows };
  }

  async reviewRiskCase(staffUserId: string, dto: ReviewRiskCaseDto) {
    if (!dto.note.trim()) throw new BadRequestException('A review note is required');
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT id, user_id FROM trust_risk_cases
         WHERE id = $1 AND status IN ('open', 'investigating')
         FOR UPDATE`,
        [dto.caseId],
      );
      const riskCase = found.rows[0];
      if (!riskCase) throw new NotFoundException('Open risk case not found');
      await client.query(
        `UPDATE trust_risk_cases
         SET status = $2, assigned_to = $3, resolution_note = $4,
             resolved_at = CASE WHEN $2 = 'investigating' THEN NULL ELSE now() END
         WHERE id = $1`,
        [dto.caseId, dto.decision, staffUserId, dto.note.trim()],
      );
      const reviewStatus = dto.decision === 'investigating'
        ? 'under_review'
        : dto.decision === 'cleared' ? 'cleared' : 'actioned';
      await client.query(
        'UPDATE app_users SET trust_review_status = $2 WHERE id = $1',
        [riskCase.user_id, reviewStatus],
      );
      await client.query(
        `INSERT INTO trust_risk_audit (case_id, staff_user_id, action, note)
         VALUES ($1, $2, $3, $4)`,
        [dto.caseId, staffUserId, dto.decision, dto.note.trim()],
      );
      await client.query('COMMIT');
      return { caseId: dto.caseId, decision: dto.decision, automatedEnforcement: false };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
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

  async openUserReports() {
    const result = await this.db.query(
      `SELECT r.id AS "reportId",
              r.reporter_user_id AS "reporterUserId",
              reporter.display_name AS "reporterName",
              r.reported_user_id AS "reportedUserId",
              reported.display_name AS "reportedName",
              r.category, r.description, r.status,
              r.created_at AS "createdAt"
       FROM safety_reports r
       LEFT JOIN user_profiles reporter ON reporter.user_id = r.reporter_user_id
       LEFT JOIN user_profiles reported ON reported.user_id = r.reported_user_id
       WHERE r.status IN ('open', 'triage', 'investigating')
       ORDER BY r.created_at ASC
       LIMIT 100`,
    );
    return { items: result.rows };
  }

  async reviewUserReport(staffUserId: string, dto: ReviewUserReportDto) {
    if (['actioned', 'dismissed'].includes(dto.status) && !dto.resolutionNote?.trim()) {
      throw new BadRequestException('A resolution note is required to close a report');
    }
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT id, reported_user_id FROM safety_reports
         WHERE id = $1 AND status IN ('open', 'triage', 'investigating')
           AND reporter_user_id <> $2 AND reported_user_id <> $2
         FOR UPDATE`,
        [dto.reportId, staffUserId],
      );
      const report = found.rows[0];
      if (!report) throw new NotFoundException('Open safety report not found');
      await client.query(
        `UPDATE safety_reports
         SET status = $2, reviewed_by = $3, reviewed_at = now(),
             resolution_note = $4
         WHERE id = $1`,
        [dto.reportId, dto.status, staffUserId, dto.resolutionNote?.trim() || null],
      );
      await client.query(
        `INSERT INTO moderation_events (staff_user_id, subject_user_id, action, reason)
         VALUES ($1, $2, $3, $4)`,
        [staffUserId, report.reported_user_id, `user_report_${dto.status}`, dto.resolutionNote?.trim() || null],
      );
      await client.query('COMMIT');
      return { reportId: dto.reportId, status: dto.status };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }


  async openTrustRiskCases() {
    const result = await this.db.query(
      `SELECT c.id AS "caseId", c.user_id AS "userId",
              c.status, c.risk_score AS "riskScore",
              c.signal_summary AS "signalSummary",
              c.first_seen_at AS "firstSeenAt",
              c.last_seen_at AS "lastSeenAt"
       FROM trust_risk_cases c
       WHERE c.status IN ('open', 'investigating')
       ORDER BY c.risk_score DESC, c.last_seen_at DESC
       LIMIT 100`,
    );
    return { items: result.rows };
  }

  async reviewTrustRiskCase(staffUserId: string, dto: ReviewTrustRiskCaseDto) {
    const note = dto.note.trim();
    if (!note) throw new BadRequestException('A review note is required');
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `SELECT id, user_id FROM trust_risk_cases
         WHERE id = $1 AND status IN ('open', 'investigating')
           AND user_id <> $2
         FOR UPDATE`,
        [dto.caseId, staffUserId],
      );
      const riskCase = found.rows[0];
      if (!riskCase) throw new NotFoundException('Open risk case not found');
      await client.query(
        `UPDATE trust_risk_cases
         SET status = $2, assigned_to = $3,
             resolution_note = $4,
             resolved_at = CASE WHEN $2 IN ('cleared', 'actioned') THEN now() ELSE NULL END
         WHERE id = $1`,
        [dto.caseId, dto.action, staffUserId, note],
      );
      await client.query(
        `INSERT INTO trust_risk_audit (case_id, staff_user_id, action, note)
         VALUES ($1, $2, $3, $4)`,
        [dto.caseId, staffUserId, dto.action, note],
      );
      if (dto.action === 'cleared') {
        await client.query(
          "UPDATE app_users SET trust_review_status = 'cleared' WHERE id = $1",
          [riskCase.user_id],
        );
      } else if (dto.action === 'actioned') {
        await client.query(
          "UPDATE app_users SET trust_review_status = 'actioned' WHERE id = $1",
          [riskCase.user_id],
        );
      } else {
        await client.query(
          "UPDATE app_users SET trust_review_status = 'under_review' WHERE id = $1",
          [riskCase.user_id],
        );
      }
      await client.query('COMMIT');
      return { caseId: dto.caseId, status: dto.action };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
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
