import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';

type ActivityType = 'swipe' | 'message';

function detectMessageRisk(content: string) {
  const signals: Record<string, number> = {};
  let score = 0;
  const hasExternalLink = /(?:https?:\/\/|www\.)\S+/i.test(content);
  const hasShortLink = /\b(?:bit\.ly|tinyurl\.com|t\.co|cutt\.ly|is\.gd|rebrand\.ly)\b/i.test(content);
  const requestsMoney = /\b(?:send|transfer|pay|deposit|wire|upi|paynow|crypto|bitcoin|gift\s?card)\b.{0,60}\b(?:money|cash|payment|funds|deposit|account|wallet|me)\b/i.test(content)
    || /\b(?:money|cash|payment|funds)\b.{0,60}\b(?:send|transfer|pay|deposit|wire|upi|paynow|crypto|bitcoin)\b/i.test(content);

  if (hasExternalLink) {
    signals.external_link_shared = 1;
    score += 20;
  }
  if (hasShortLink) {
    signals.shortened_link_shared = 1;
    score += 20;
  }
  if (requestsMoney) {
    signals.payment_or_money_solicitation = 1;
    score += 35;
  }
  return { signals, score };
}

@Injectable()
export class TrustRiskService {
  constructor(@Inject(PG_POOL) private readonly db: Pool, private readonly config: ConfigService) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpiredActivityEvents() {
    let deleted = 0;
    while (true) {
      const result = await this.db.query(
        `WITH expired AS (
           SELECT id FROM trust_activity_events
           WHERE created_at < now() - interval '30 days'
           ORDER BY created_at ASC
           LIMIT 5000
           FOR UPDATE SKIP LOCKED
         )
         DELETE FROM trust_activity_events event
         USING expired
         WHERE event.id = expired.id
         RETURNING event.id`,
      );
      deleted += result.rowCount ?? 0;
      if ((result.rowCount ?? 0) < 5000) break;
    }
    return deleted;
  }

  async recordActivity(userId: string, type: ActivityType, normalizedContent?: string) {
    const hmacKey = this.config.get<string>('TRUST_SIGNAL_HMAC_SECRET') ?? this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const eventHash = normalizedContent
      ? createHmac('sha256', hmacKey).update(normalizedContent).digest('hex')
      : null;
    await this.db.query(
      'INSERT INTO trust_activity_events (user_id, event_type, event_hash) VALUES ($1, $2, $3)',
      [userId, type, eventHash],
    );

    const counts = await this.db.query(
      `SELECT
         count(*) FILTER (WHERE created_at > now() - interval '60 seconds')::int AS last_minute,
         count(*) FILTER (WHERE created_at > now() - interval '5 minutes')::int AS last_five_minutes,
         count(*) FILTER (WHERE event_hash IS NOT NULL AND created_at > now() - interval '10 minutes')::int AS hashed_events,
         count(DISTINCT event_hash) FILTER (WHERE event_hash IS NOT NULL AND created_at > now() - interval '10 minutes')::int AS distinct_hashes
       FROM trust_activity_events
       WHERE user_id = $1 AND event_type = $2 AND created_at > now() - interval '10 minutes'`,
      [userId, type],
    );
    const row = counts.rows[0];
    const signals: Record<string, number> = {};
    let score = 0;
    if (type === 'message' && normalizedContent) {
      const messageRisk = detectMessageRisk(normalizedContent);
      Object.assign(signals, messageRisk.signals);
      score += messageRisk.score;
    }
    if (type === 'swipe' && row.last_minute > 45) {
      signals.rapid_swipes_per_minute = row.last_minute;
      score += 35;
    }
    if (type === 'swipe' && row.last_five_minutes > 150) {
      signals.high_swipe_volume_five_minutes = row.last_five_minutes;
      score += 25;
    }
    if (type === 'message' && row.last_minute > 18) {
      signals.high_message_volume_per_minute = row.last_minute;
      score += 30;
    }
    if (type === 'message' && row.hashed_events >= 8 && row.distinct_hashes <= 2) {
      signals.repetitive_message_pattern = row.hashed_events;
      score += 35;
    }
    if (score < 35) return { flagged: false, score: 0, signals: {} };

    const riskScore = Math.min(100, score);
    await this.db.query(
      `INSERT INTO trust_risk_cases (user_id, risk_score, signal_summary)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (user_id) WHERE status IN ('open', 'investigating')
       DO UPDATE SET risk_score = GREATEST(trust_risk_cases.risk_score, EXCLUDED.risk_score),
                     signal_summary = trust_risk_cases.signal_summary || EXCLUDED.signal_summary,
                     last_seen_at = now()`,
      [userId, riskScore, JSON.stringify(signals)],
    );
    await this.db.query(
      `UPDATE app_users SET trust_review_status = 'review_required'
       WHERE id = $1 AND trust_review_status IN ('clear', 'cleared')`,
      [userId],
    );
    return { flagged: true, score: riskScore, signals };
  }
}
