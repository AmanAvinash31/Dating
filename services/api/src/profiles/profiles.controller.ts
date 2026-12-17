import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ProfileDto } from './profile.dto';
import { ProfilesService } from './profiles.service';

type AuthRequest = Request & { user: { sub: string } };

@Controller('profiles')
@UseGuards(JwtAuthGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get('me')
  getMine(@Req() request: AuthRequest) {
    return this.profiles.getMine(request.user.sub);
  }

  @Put('me')
  saveMine(@Req() request: AuthRequest, @Body() dto: ProfileDto) {
    return this.profiles.saveMine(request.user.sub, dto);
  }
}
