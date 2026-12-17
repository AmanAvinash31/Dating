import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MediaService } from './media.service';

@Injectable()
export class MediaCleanupWorker {
  private readonly logger = new Logger(MediaCleanupWorker.name);

  constructor(private readonly media: MediaService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async processPendingCleanup() {
    try {
      const result = await this.media.processCleanupJobs(20);
      if (result.processed || result.failed) {
        this.logger.log(
          `Media cleanup batch completed: ${result.processed} deleted, ${result.failed} failed`,
        );
      }
    } catch (error) {
      this.logger.error(
        'Media cleanup batch failed',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
