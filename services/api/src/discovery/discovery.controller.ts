import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DiscoveryQueryDto, SwipeDto } from './discovery.dto';
import { DiscoveryService } from './discovery.service';

type AuthRequest = Request & { user: { sub: string } };

@Controller('discovery')
@UseGuards(JwtAuthGuard)
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  getCandidates(@Req() request: AuthRequest, @Query() query: DiscoveryQueryDto) {
    return this.discovery.getCandidates(request.user.sub, query);
  }

  @Post('swipes')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  swipe(@Req() request: AuthRequest, @Body() dto: SwipeDto) {
    return this.discovery.swipe(request.user.sub, dto);
  }
}
