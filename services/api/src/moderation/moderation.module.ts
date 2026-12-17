import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';
import { StaffGuard } from './staff.guard';

@Module({
  imports: [AuthModule],
  controllers: [ModerationController],
  providers: [ModerationService, StaffGuard],
})
export class ModerationModule {}
