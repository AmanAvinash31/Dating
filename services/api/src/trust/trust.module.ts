import { Global, Module } from '@nestjs/common';
import { TrustRiskService } from './trust-risk.service';

@Global()
@Module({ providers: [TrustRiskService], exports: [TrustRiskService] })
export class TrustModule {}
