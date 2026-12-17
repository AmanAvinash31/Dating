import { CanActivate, ExecutionContext, Inject, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import type { Request } from 'express';

type StaffRequest = Request & { user?: { sub: string } };

@Injectable()
export class StaffGuard implements CanActivate {
  constructor(@Inject(PG_POOL) private readonly db: Pool) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const userId = request.user?.sub;
    if (!userId) throw new UnauthorizedException();
    const result = await this.db.query(
      `SELECT staff_role FROM app_users WHERE id = $1 AND status = 'active'`,
      [userId],
    );
    const role = result.rows[0]?.staff_role;
    if (!['moderator', 'admin'].includes(role)) throw new ForbiddenException('Staff access required');
    return true;
  }
}
