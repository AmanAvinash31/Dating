import { BadRequestException, Injectable, UnauthorizedException, ServiceUnavailableException, Inject } from '@nestjs/common';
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

  private async issueTokens(userId: string, sessionId?: string) {
    const accessToken = await this.jwt.signAsync({ sub: userId, sid: sessionId });
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400000);
    if (sessionId) {
      await this.db.query(
        'UPDATE auth_sessions SET refresh_token_hash = $1, expires_at = $2, last_used_at = now() WHERE id = $3 AND revoked_at IS NULL',
        [hashToken(refreshToken), expiresAt, sessionId],
      );
    } else {
      await this.db.query(
        'INSERT INTO auth_sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, $3)',
        [userId, hashToken(refreshToken), expiresAt],
      );
    }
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
    // Verification email delivery is not faked; pending accounts cannot sign in yet.
    return { status: 'verification_required', message: 'Account created. Complete email verification before signing in.' };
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
    return this.issueTokens(user.id);
  }

  async refresh(token: string) {
    if (!token || token.length < 40) throw new UnauthorizedException('Invalid refresh session');
    const result = await this.db.query(
      'SELECT id, user_id FROM auth_sessions WHERE refresh_token_hash = $1 AND revoked_at IS NULL AND expires_at > now() LIMIT 1',
      [hashToken(token)],
    );
    const session = result.rows[0];
    if (!session) throw new UnauthorizedException('Refresh session expired or revoked');
    const user = await this.db.query('SELECT status, email_verified_at FROM app_users WHERE id = $1', [session.user_id]);
    if (user.rows[0]?.status !== 'active' || !user.rows[0]?.email_verified_at) {
      throw new UnauthorizedException('Account is not active');
    }
    return this.issueTokens(session.user_id, session.id);
  }

  async logout(token: string): Promise<void> {
    if (!token) return;
    await this.db.query(
      'UPDATE auth_sessions SET revoked_at = now() WHERE refresh_token_hash = $1 AND revoked_at IS NULL',
      [hashToken(token)],
    );
  }
}
