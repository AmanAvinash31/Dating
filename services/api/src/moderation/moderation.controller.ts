import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ReviewPhotoDto, ReviewUserReportDto, ReviewRiskCaseDto, ReviewTrustRiskCaseDto } from './moderation.dto';
import { ModerationService } from './moderation.service';
import { StaffGuard } from './staff.guard';

type StaffRequest = Request & { user: { sub: string } };

@Controller('admin/moderation')
@UseGuards(JwtAuthGuard, StaffGuard)
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('photos/pending')
  pendingPhotos() {
    return this.moderation.pendingPhotos();
  }

  @Post('photos/review')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reviewPhoto(@Req() request: StaffRequest, @Body() dto: ReviewPhotoDto) {
    return this.moderation.reviewPhoto(request.user.sub, dto);
  }


  @Get('trust-risk/open')
  openTrustRiskCases() {
    return this.moderation.openTrustRiskCases();
  }

  @Post('trust-risk/review')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reviewTrustRiskCase(@Req() request: StaffRequest, @Body() dto: ReviewTrustRiskCaseDto) {
    return this.moderation.reviewTrustRiskCase(request.user.sub, dto);
  }

  @Get('user-reports/open')
  openUserReports() {
    return this.moderation.openUserReports();
  }

  @Post('user-reports/review')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reviewUserReport(@Req() request: StaffRequest, @Body() dto: ReviewUserReportDto) {
    return this.moderation.reviewUserReport(request.user.sub, dto);
  }

  @Get('risk-cases/open')
  openRiskCases() {
    return this.moderation.openRiskCases();
  }

  @Post('risk-cases/review')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reviewRiskCase(@Req() request: StaffRequest, @Body() dto: ReviewRiskCaseDto) {
    return this.moderation.reviewRiskCase(request.user.sub, dto);
  }
}
