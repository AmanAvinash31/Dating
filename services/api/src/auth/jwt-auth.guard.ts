import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

type AuthenticatedRequest = Request & {
  user?: { sub: string; sid?: string; iat?: number; exp?: number };
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const [scheme, token] = authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('A valid bearer access token is required');
    }
    try {
      request.user = await this.jwt.verifyAsync<{ sub: string; sid?: string; iat?: number; exp?: number }>(token);
      if (!request.user?.sub) throw new UnauthorizedException('Invalid access token');
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
