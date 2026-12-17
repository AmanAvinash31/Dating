import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { PreferencesDto } from './preferences.dto';

@Injectable()
export class PreferencesService {
  constructor(@Inject(PG_POOL) private readonly db: Pool) {}

  async getMine(userId: string) {
    const result = await this.db.query(
      'SELECT min_age, max_age, max_distance_km, interested_in, show_me FROM user_preferences WHERE user_id = $1',
      [userId],
    );
    return result.rows[0] ?? { min_age: 18, max_age: 99, max_distance_km: 50, interested_in: [], show_me: true };
  }

  async saveMine(userId: string, dto: PreferencesDto) {
    const current = await this.getMine(userId);
    const minAge = dto.minAge ?? current.min_age;
    const maxAge = dto.maxAge ?? current.max_age;
    if (maxAge < minAge) throw new BadRequestException('Maximum preferred age must be at least the minimum age');
    const result = await this.db.query(
      `INSERT INTO user_preferences (user_id, min_age, max_age, max_distance_km, interested_in, show_me)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id) DO UPDATE SET min_age = EXCLUDED.min_age,
         max_age = EXCLUDED.max_age, max_distance_km = EXCLUDED.max_distance_km,
         interested_in = EXCLUDED.interested_in, show_me = EXCLUDED.show_me, updated_at = now()
       RETURNING min_age, max_age, max_distance_km, interested_in, show_me`,
      [userId, minAge, maxAge, dto.maxDistanceKm ?? current.max_distance_km,
       dto.interestedIn ?? current.interested_in, dto.showMe ?? current.show_me],
    );
    return result.rows[0];
  }
}
