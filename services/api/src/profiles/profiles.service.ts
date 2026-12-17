import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { ProfileDto } from './profile.dto';

@Injectable()
export class ProfilesService {
  constructor(@Inject(PG_POOL) private readonly db: Pool) {}

  async getMine(userId: string) {
    const result = await this.db.query(
      'SELECT display_name, bio, gender_identity, visibility, created_at, updated_at FROM user_profiles WHERE user_id = $1',
      [userId],
    );
    if (!result.rows[0]) throw new NotFoundException('Profile has not been created');
    return result.rows[0];
  }

  async saveMine(userId: string, dto: ProfileDto) {
    const result = await this.db.query(
      `INSERT INTO user_profiles (user_id, display_name, bio, gender_identity, visibility)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         bio = EXCLUDED.bio,
         gender_identity = EXCLUDED.gender_identity,
         visibility = EXCLUDED.visibility,
         updated_at = now()
       RETURNING display_name, bio, gender_identity, visibility, created_at, updated_at`,
      [userId, dto.displayName.trim(), dto.bio?.trim() ?? null, dto.genderIdentity?.trim() ?? null, dto.visibility ?? 'discoverable'],
    );
    return result.rows[0];
  }
}
