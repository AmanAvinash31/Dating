import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { DiscoveryQueryDto, SwipeDto } from './discovery.dto';
import { MediaService } from '../profiles/media.service';

@Injectable()
export class DiscoveryService {
  constructor(@Inject(PG_POOL) private readonly db: Pool, private readonly media: MediaService) {}

  async getCandidates(userId: string, query: DiscoveryQueryDto) {
    const account = await this.db.query(
      `SELECT status, email_verified_at, age_assurance_status
       FROM app_users WHERE id = $1`,
      [userId],
    );
    const currentUser = account.rows[0];
    if (!currentUser || currentUser.status !== 'active' || !currentUser.email_verified_at) {
      throw new ForbiddenException('An active, email-verified account is required');
    }
    if (currentUser.age_assurance_status !== 'verified') {
      throw new ForbiddenException('Complete age verification before using discovery');
    }
    const limit = query.limit === undefined ? 20 : Number(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException('Limit must be between 1 and 50');
    }
    if (query.cursor && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(query.cursor)) {
      throw new BadRequestException('Invalid discovery cursor');
    }

    const actor = await this.db.query(
      `SELECT status, email_verified_at, age_assurance_status, date_of_birth
       FROM app_users WHERE id = $1`,
      [userId],
    );
    const account = actor.rows[0];
    if (!account || account.status !== 'active' || !account.email_verified_at) {
      throw new ForbiddenException('Verify and activate your account before using discovery');
    }
    if (account.age_assurance_status !== 'verified' || !account.date_of_birth) {
      throw new ForbiddenException('Complete age assurance before using discovery');
    }

    const result = await this.db.query(
      `SELECT p.user_id AS "userId", p.display_name AS "displayName",
              p.bio, p.gender_identity AS "genderIdentity",
              CASE WHEN u.date_of_birth IS NULL THEN NULL
                ELSE date_part('year', age(current_date, u.date_of_birth))::int END AS age,
              COALESCE(
                json_agg(json_build_object('id', ph.id, 'contentType', ph.content_type)
                  ORDER BY ph.is_primary DESC, ph.created_at ASC)
                  FILTER (WHERE ph.id IS NOT NULL), '[]'::json
              ) AS photos
       FROM app_users me
       LEFT JOIN user_preferences mine_pref ON mine_pref.user_id = me.id
       JOIN app_users u ON u.id <> me.id AND u.status = 'active'
         AND u.email_verified_at IS NOT NULL
         AND u.age_assurance_status = 'verified'
         AND u.date_of_birth IS NOT NULL
       JOIN user_profiles p ON p.user_id = u.id AND p.visibility = 'discoverable'
       LEFT JOIN user_preferences candidate_pref ON candidate_pref.user_id = u.id
       LEFT JOIN profile_photos ph ON ph.user_id = u.id AND ph.moderation_status = 'approved'
       WHERE me.id = $1
         AND me.status = 'active' AND me.email_verified_at IS NOT NULL
         AND me.age_assurance_status = 'verified'
         AND COALESCE(mine_pref.show_me, true) = true
         AND COALESCE(candidate_pref.show_me, true) = true
         AND date_part('year', age(current_date, u.date_of_birth)) BETWEEN COALESCE(mine_pref.min_age, 18) AND COALESCE(mine_pref.max_age, 99)
         AND date_part('year', age(current_date, me.date_of_birth)) BETWEEN COALESCE(candidate_pref.min_age, 18) AND COALESCE(candidate_pref.max_age, 99)
         AND (cardinality(COALESCE(mine_pref.interested_in, '{}'::text[])) = 0 OR lower(replace(coalesce(p.gender_identity, ''), ' ', '_')) = ANY(COALESCE(mine_pref.interested_in, '{}'::text[])))
         AND (cardinality(COALESCE(candidate_pref.interested_in, '{}'::text[])) = 0 OR lower(replace(coalesce((SELECT mp.gender_identity FROM user_profiles mp WHERE mp.user_id = me.id), ''), ' ', '_')) = ANY(COALESCE(candidate_pref.interested_in, '{}'::text[])))
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
           (b.blocker_user_id = me.id AND b.blocked_user_id = u.id) OR
           (b.blocker_user_id = u.id AND b.blocked_user_id = me.id))
         AND NOT EXISTS (SELECT 1 FROM user_swipes s WHERE s.actor_user_id = me.id AND s.target_user_id = u.id)
         AND NOT EXISTS (SELECT 1 FROM user_matches m WHERE
           (m.user_low_id = LEAST(me.id, u.id) AND m.user_high_id = GREATEST(me.id, u.id)))
         AND ($2::uuid IS NULL OR u.id > $2::uuid)
       GROUP BY p.user_id, p.display_name, p.bio, p.gender_identity, u.date_of_birth
       ORDER BY u.id ASC
       LIMIT $3`,
      [userId, query.cursor ?? null, limit],
    );
    const rows = result.rows;
    const photoIds = rows.flatMap((row) =>
      (row.photos as Array<{ id: string }>).map((photo) => photo.id),
    );
    const photoUrls = await this.media.createApprovedPhotoUrls(photoIds);
    const items = rows.map((row) => ({
      ...row,
      photos: (row.photos as Array<{ id: string; contentType: string }>).map((photo) => ({
        ...photo,
        url: photoUrls.get(photo.id) ?? null,
      })),
    }));
    return {
      items,
      nextCursor: rows.length === limit ? rows[rows.length - 1].userId : null,
    };
  }

  async swipe(userId: string, dto: SwipeDto) {
    if (userId === dto.targetUserId) throw new BadRequestException('You cannot interact with your own profile');
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `SELECT pg_advisory_xact_lock(hashtextextended(
          LEAST($1::text, $2::text) || ':' || GREATEST($1::text, $2::text), 0
        ))`,
        [userId, dto.targetUserId],
      );
      const eligible = await client.query(
        `SELECT u.id
         FROM app_users u
         JOIN user_profiles p ON p.user_id = u.id AND p.visibility = 'discoverable'
         LEFT JOIN user_preferences pref ON pref.user_id = u.id
         WHERE u.id = $1 AND u.status = 'active'
           AND u.email_verified_at IS NOT NULL
           AND u.age_assurance_status = 'verified'
           AND EXISTS (
             SELECT 1 FROM app_users actor
             WHERE actor.id = $2 AND actor.status = 'active'
               AND actor.email_verified_at IS NOT NULL
               AND actor.age_assurance_status = 'verified'
               AND actor.date_of_birth IS NOT NULL
           )
           AND u.date_of_birth IS NOT NULL
           AND COALESCE(pref.show_me, true) = true
           AND date_part('year', age(current_date, u.date_of_birth)) BETWEEN
             COALESCE((SELECT min_age FROM user_preferences WHERE user_id = $2), 18) AND
             COALESCE((SELECT max_age FROM user_preferences WHERE user_id = $2), 99)
           AND date_part('year', age(current_date, (SELECT date_of_birth FROM app_users WHERE id = $2))) BETWEEN
             COALESCE((SELECT min_age FROM user_preferences WHERE user_id = u.id), 18) AND
             COALESCE((SELECT max_age FROM user_preferences WHERE user_id = u.id), 99)
           AND COALESCE((SELECT show_me FROM user_preferences WHERE user_id = u.id), true) = true
           AND COALESCE((SELECT show_me FROM user_preferences WHERE user_id = $2), true) = true
           AND (
             cardinality(COALESCE((SELECT interested_in FROM user_preferences WHERE user_id = $2), '{}'::text[])) = 0
             OR lower(replace(coalesce(p.gender_identity, ''), ' ', '_')) =
               ANY(COALESCE((SELECT interested_in FROM user_preferences WHERE user_id = $2), '{}'::text[]))
           )
           AND (
             cardinality(COALESCE((SELECT interested_in FROM user_preferences WHERE user_id = u.id), '{}'::text[])) = 0
             OR lower(replace(coalesce((SELECT gender_identity FROM user_profiles WHERE user_id = $2), ''), ' ', '_')) =
               ANY(COALESCE((SELECT interested_in FROM user_preferences WHERE user_id = u.id), '{}'::text[]))
           )
           AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE
             (b.blocker_user_id = $2 AND b.blocked_user_id = u.id) OR
             (b.blocker_user_id = u.id AND b.blocked_user_id = $2))
         FOR UPDATE OF u`,
        [dto.targetUserId, userId],
      );
      if (!eligible.rows[0]) throw new BadRequestException('This profile is unavailable');
      await client.query(
        `INSERT INTO user_swipes (actor_user_id, target_user_id, action)
         VALUES ($1, $2, $3)
         ON CONFLICT (actor_user_id, target_user_id)
         DO UPDATE SET action = EXCLUDED.action, updated_at = now()`,
        [userId, dto.targetUserId, dto.action],
      );

      let match = null;
      if (dto.action === 'like') {
        const reciprocal = await client.query(
          `SELECT 1 FROM user_swipes
           WHERE actor_user_id = $1 AND target_user_id = $2 AND action = 'like'`,
          [dto.targetUserId, userId],
        );
        if (reciprocal.rows[0]) {
          const inserted = await client.query(
            `INSERT INTO user_matches (user_low_id, user_high_id)
             VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid))
             ON CONFLICT (user_low_id, user_high_id) DO NOTHING
             RETURNING id`,
            [userId, dto.targetUserId],
          );
          match = inserted.rows[0] ?? null;
        }
      }
      await client.query('COMMIT');
      return { action: dto.action, matched: Boolean(match), matchId: match?.id ?? null };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
