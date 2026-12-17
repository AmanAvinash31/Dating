import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';
import { PreferencesService } from './preferences.service';
import { MediaService } from './media.service';

@Module({
  imports: [AuthModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, PreferencesService, MediaService],
  exports: [MediaService],
})
export class ProfilesModule {}
