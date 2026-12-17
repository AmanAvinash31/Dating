import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { BlockUserDto, MessageQueryDto, ReportMessageDto, ReportUserDto, SendMessageDto } from './matches.dto';
import { TrustRiskService } from '../trust/trust-risk.service';
import { TrustRiskService } from '../trust/trust-risk.service';

@Injectable()
export class MatchesService {
  constructor(@Inject(PG_POOL) private readonly db: Pool, private readonly trustRisk: TrustRiskService) {}

  async canConnect(userId: string): Promise<boolean> {
    const result = await this.db.query(
      `SELECT 1 FROM app_users
       WHERE id = $1 AND status = 'active' AND email_verified_at IS NOT NULL`,
      [userId],
    );
    return Boolean(result.rows[0]);
  }

  async canAccess(matchId: string, userId: string): Promise<boolean> {
    try {
      await this.assertActiveMember(matchId, userId);
      return true;
    } catch {
      return false;
    }
  }

  async listMine(userId: string) {
    const result = await this.db.query(
      `SELECT m.id, m.created_at AS "createdAt",
              CASE WHEN m.user_low_id = $1 THEN m.user_high_id ELSE m.user_low_id END AS "otherUserId",
              p.display_name AS "displayName",
              (SELECT body FROM chat_messages cm WHERE cm.match_id = m.id AND cm.deleted_at IS NULL
               ORDER BY cm.created_at DESC LIMIT 1) AS "lastMessage",
              (SELECT created_at FROM chat_messages cm WHERE cm.match_id = m.id
               ORDER BY cm.created_at DESC LIMIT 1) AS "lastMessageAt"
       FROM user_matches m
       JOIN app_users other ON other.id = CASE WHEN m.user_low_id = $1 THEN m.user_high_id ELSE m.user_low_id END
       JOIN user_profiles p ON p.user_id = other.id
       WHERE (m.user_low_id = $1 OR m.user_high_id = $1)
         AND m.status = 'active' AND other.status = 'active'
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
           (b.blocker_user_id = $1 AND b.blocked_user_id = other.id) OR
           (b.blocker_user_id = other.id AND b.blocked_user_id = $1))
       ORDER BY COALESCE((SELECT max(created_at) FROM chat_messages cm WHERE cm.match_id = m.id), m.created_at) DESC
       LIMIT 100`,
      [userId],
    );
    return { items: result.rows };
  }

  private async assertActiveMember(matchId: string, userId: string, client = this.db) {
    const result = await client.query(
      `SELECT m.id, m.user_low_id, m.user_high_id
       FROM user_matches m
       WHERE m.id = $1 AND m.status = 'active'
         AND (m.user_low_id = $2 OR m.user_high_id = $2)
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
           (b.blocker_user_id = m.user_low_id AND b.blocked_user_id = m.user_high_id) OR
           (b.blocker_user_id = m.user_high_id AND b.blocked_user_id = m.user_low_id))`,
      [matchId, userId],
    );
    if (!result.rows[0]) throw new NotFoundException('Active match not found');
    return result.rows[0];
  }

  async getMessages(matchId: string, userId: string, query: MessageQueryDto) {
    await this.assertActiveMember(matchId, userId);
    const limit = query.limit === undefined ? 30 : Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new BadRequestException('Limit must be between 1 and 100');
    const result = await this.db.query(
      `SELECT id, sender_user_id AS "senderUserId", body, created_at AS "createdAt"
       FROM chat_messages
       WHERE match_id = $1 AND deleted_at IS NULL
         AND (
           $2::timestamptz IS NULL
           OR (
             CASE
               WHEN $3::uuid IS NULL THEN created_at < $2::timestamptz
               ELSE (created_at, id) < ($2::timestamptz, $3::uuid)
             END
           )
         )
       ORDER BY created_at DESC, id DESC LIMIT $4`,
      [matchId, query.before ?? null, query.beforeId ?? null, limit],
    );
    const oldestMessage = result.rows[result.rows.length - 1];
    return {
      items: result.rows.reverse(),
      nextCursor: result.rows.length === limit && oldestMessage
        ? { before: oldestMessage.createdAt, beforeId: oldestMessage.id }
        : null,
    };
  }

  async sendMessage(matchId: string, userId: string, dto: SendMessageDto) {
    const body = dto.body.trim();
    if (!body) throw new BadRequestException('Message cannot be empty');
    const result = await this.db.query(
      `INSERT INTO chat_messages (match_id, sender_user_id, body)
       SELECT m.id, $2, $3 FROM user_matches m
       WHERE m.id = $1 AND m.status = 'active'
         AND (m.user_low_id = $2 OR m.user_high_id = $2)
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
           (b.blocker_user_id = m.user_low_id AND b.blocked_user_id = m.user_high_id) OR
           (b.blocker_user_id = m.user_high_id AND b.blocked_user_id = m.user_low_id))
       RETURNING id, sender_user_id AS "senderUserId", body, created_at AS "createdAt"`,
      [matchId, userId, body],
    );
    if (!result.rows[0]) throw new NotFoundException('Active match not found');
    try {
      await this.trustRisk.recordActivity(userId, 'message', body.toLowerCase().replace(/\\s+/g, ' ').trim());
    } catch {
      // Risk telemetry must not block a valid message send.
    }
    return result.rows[0];
  }

  async endMatch(matchId: string, userId: string) {
    const result = await this.db.query(
      `UPDATE user_matches SET status = 'unmatched', ended_by = $2, ended_at = now()
       WHERE id = $1 AND status = 'active' AND (user_low_id = $2 OR user_high_id = $2)
       RETURNING id`,
      [matchId, userId],
    );
    if (!result.rows[0]) throw new NotFoundException('Active match not found');
    return { ended: true };
  }

  async blockUser(userId: string, dto: BlockUserDto) {
    if (userId === dto.userId) throw new BadRequestException('You cannot block yourself');
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'INSERT INTO user_blocks (blocker_user_id, blocked_user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [userId, dto.userId],
      );
      await client.query(
        `UPDATE user_matches SET status = 'blocked', ended_by = $1, ended_at = now()
         WHERE status = 'active' AND
           ((user_low_id = $1 AND user_high_id = $2) OR (user_low_id = $2 AND user_high_id = $1))`,
        [userId, dto.userId],
      );
      await client.query('COMMIT');
      return { blocked: true };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async reportUser(userId: string, dto: ReportUserDto) {
    if (userId === dto.userId) {
      throw new BadRequestException('You cannot report your own account');
    }
    const target = await this.db.query(
      "SELECT id FROM app_users WHERE id = $1 AND status <> 'closed'",
      [dto.userId],
    );
    if (!target.rows[0]) throw new NotFoundException('Member not found');
    const result = await this.db.query(
      `INSERT INTO safety_reports (reporter_user_id, reported_user_id, category, description)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [userId, dto.userId, dto.category, dto.description?.trim() || null],
    );
    return { reported: true, reportId: result.rows[0].id };
  }

  async reportMessage(userId: string, dto: ReportMessageDto) {
    const result = await this.db.query(
      `SELECT cm.id, cm.match_id, m.user_low_id, m.user_high_id
       FROM chat_messages cm JOIN user_matches m ON m.id = cm.match_id
       WHERE cm.id = $1 AND cm.sender_user_id <> $2 AND (m.user_low_id = $2 OR m.user_high_id = $2)`,
      [dto.messageId, userId],
    );
    const message = result.rows[0];
    if (!message) throw new NotFoundException('Message not found');
    if (message.user_low_id !== userId && message.user_high_id !== userId) throw new ForbiddenException();
    await this.db.query(
      `INSERT INTO chat_message_reports (message_id, reporter_user_id, reason, details)
       VALUES ($1, $2, $3, $4) ON CONFLICT (message_id, reporter_user_id) DO NOTHING`,
      [dto.messageId, userId, dto.reason, dto.details?.trim() || null],
    );
    return { reported: true };
  }
}
