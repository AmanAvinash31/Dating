import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BlockUserDto, MessageQueryDto, ReportMessageDto, ReportUserDto, SendMessageDto } from './matches.dto';
import { MatchesService } from './matches.service';
import { MatchesGateway } from './matches.gateway';

type AuthRequest = Request & { user: { sub: string } };

@Controller()
@UseGuards(JwtAuthGuard)
export class MatchesController {
  constructor(private readonly matches: MatchesService, private readonly gateway: MatchesGateway) {}

  @Get('matches')
  listMine(@Req() request: AuthRequest) {
    return this.matches.listMine(request.user.sub);
  }

  @Post('matches/:matchId/messages')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  sendMessage(@Req() request: AuthRequest, @Param('matchId') matchId: string, @Body() dto: SendMessageDto) {
    return this.matches.sendMessage(matchId, request.user.sub, dto).then((message) => {
      this.gateway.publishMessage(matchId, message);
      return message;
    });
  }

  @Get('matches/:matchId/messages')
  getMessages(@Req() request: AuthRequest, @Param('matchId') matchId: string, @Query() query: MessageQueryDto) {
    return this.matches.getMessages(matchId, request.user.sub, query);
  }

  @Delete('matches/:matchId')
  endMatch(@Req() request: AuthRequest, @Param('matchId') matchId: string) {
    return this.matches.endMatch(matchId, request.user.sub);
  }

  @Post('safety/blocks')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  blockUser(@Req() request: AuthRequest, @Body() dto: BlockUserDto) {
    return this.matches.blockUser(request.user.sub, dto);
  }

  @Post('safety/user-reports')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  reportUser(@Req() request: AuthRequest, @Body() dto: ReportUserDto) {
    return this.matches.reportUser(request.user.sub, dto);
  }

  @Post('safety/message-reports')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  reportMessage(@Req() request: AuthRequest, @Body() dto: ReportMessageDto) {
    return this.matches.reportMessage(request.user.sub, dto);
  }

  @Post('safety/user-reports')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  reportUser(@Req() request: AuthRequest, @Body() dto: ReportUserDto) {
    return this.matches.reportUser(request.user.sub, dto);
  }
}
