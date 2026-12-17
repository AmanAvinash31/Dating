import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';
import { PreferencesService } from './preferences.service';
import { MediaService } from './media.service';
import { MediaCleanupWorker } from './media-cleanup.worker';

@Module({
  imports: [AuthModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, PreferencesService, MediaService, MediaCleanupWorker],
  exports: [MediaService],
})
export class ProfilesModule {}
