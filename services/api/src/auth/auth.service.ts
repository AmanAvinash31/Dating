import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Pool } from 'pg';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { PG_POOL } from '../database/database.module';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const REFRESH_TTL_DAYS = 30;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(@Inject(PG_POOL) private readonly db: Pool, private readonly jwt: JwtService) {}

  private assertAge18(dateOfBirth: string): void {
    const dob = new Date(`${dateOfBirth}T00:00:00.000Z`);
    if (Number.isNaN(dob.getTime()) || dob.toISOString().slice(0, 10) !== dateOfBirth) {
      throw new BadRequestException('A valid date of birth is required');
    }
    const today = new Date();
    let age = today.getUTCFullYear() - dob.getUTCFullYear();
    if (today.getUTCMonth() < dob.getUTCMonth() ||
      (today.getUTCMonth() === dob.getUTCMonth() && today.getUTCDate() < dob.getUTCDate())) age--;
    if (age < 18) throw new BadRequestException('This platform is for adults aged 18 and over');
    if (age > 120) throw new BadRequestException('Please provide a valid date of birth');
  }

  private async createSession(userId: string) {
    const accessToken = await this.jwt.signAsync({ sub: userId });
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400000);
    await this.db.query(
      'INSERT INTO auth_sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3)',
      [userId, hashToken(refreshToken), expiresAt],
    );
    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto) {
    this.assertAge18(dto.dateOfBirth);
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    try {
      await this.db.query(
        'INSERT INTO app_users (email, password_hash, date_of_birth, status) VALUES ($1, $2, $3, $4)',
        [email, passwordHash, dto.dateOfBirth, 'pending'],
      );
    } catch (error: unknown) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
        throw new BadRequestException('An account with these details already exists');
      }
      throw new ServiceUnavailableException('Unable to create account');
    }
    return {
      status: 'verification_required',
      message: 'Account created. Complete email verification before signing in.',
    };
  }

  async login(dto: LoginDto) {
    const result = await this.db.query(
      'SELECT id, password_hash, status, email_verified_at FROM app_users WHERE email = $1 LIMIT 1',
      [dto.email.trim().toLowerCase()],
    );
    const user = result.rows[0];
    if (!user || !user.password_hash || !(await argon2.verify(user.password_hash, dto.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.status !== 'active' || !user.email_verified_at) {
      throw new UnauthorizedException('Account is not active. Complete account verification first.');
    }
    return this.createSession(user.id);
  }

  async refresh(token: string) {
    if (!token || token.length < 40) throw new UnauthorizedException('Invalid refresh session');
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `SELECT s.id, s.user_id, u.status, u.email_verified_at
         FROM auth_sessions s
         INNER JOIN app_users u ON u.id = s.user_id
         WHERE s.refresh_token_hash = $1
           AND s.revoked_at IS NULL
           AND s.expires_at > now()
         FOR UPDATE OF s`,
        [hashToken(token)],
      );
      const session = result.rows[0];
      if (!session) throw new UnauthorizedException('Refresh session expired, revoked, or already rotated');
      if (session.status !== 'active' || !session.email_verified_at) {
        throw new UnauthorizedException('Account is not active');
      }

      const nextRefreshToken = randomBytes(48).toString('base64url');
      const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400000);
      const updated = await client.query(
        `UPDATE auth_sessions
         SET refresh_token_hash = $1, expires_at = $2, last_used_at = now()
         WHERE id = $3 AND refresh_token_hash = $4 AND revoked_at IS NULL`,
        [hashToken(nextRefreshToken), expiresAt, session.id, hashToken(token)],
      );
      if (updated.rowCount !== 1) throw new UnauthorizedException('Refresh session was already used');

      await client.query('COMMIT');
      const accessToken = await this.jwt.signAsync({ sub: session.user_id, sid: session.id });
      return { accessToken, refreshToken: nextRefreshToken };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async logout(token: string): Promise<void> {
    if (!token) return;
    await this.db.query(
      'UPDATE auth_sessions SET revoked_at = now() WHERE refresh_token_hash = $1 AND revoked_at IS NULL',
      [hashToken(token)],
    );
  }
}
