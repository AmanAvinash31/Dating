import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MatchesController } from './matches.controller';
import { MatchesService } from './matches.service';
import { MatchesGateway } from './matches.gateway';

@Module({
  imports: [AuthModule],
  controllers: [MatchesController],
  providers: [MatchesService, MatchesGateway],
})
export class MatchesModule {}
