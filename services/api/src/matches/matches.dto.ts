import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class MatchIdDto {
  @IsUUID()
  matchId!: string;
}

export class SendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  body!: string;
}

export class MessageQueryDto {
  @IsOptional()
  @IsDateString()
  before?: string;

  @IsOptional()
  @IsUUID()
  beforeId?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

export class BlockUserDto {
  @IsUUID()
  userId!: string;
}

export class ReportMessageDto {
  @IsUUID()
  messageId!: string;

  @IsIn(['harassment', 'scam', 'spam', 'sexual_content', 'threat', 'other'])
  reason!: 'harassment' | 'scam' | 'spam' | 'sexual_content' | 'threat' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}

export class ReportUserDto {
  @IsUUID()
  userId!: string;

  @IsIn(['harassment', 'scam', 'fake_profile', 'underage', 'sexual_content', 'spam', 'other'])
  category!: 'harassment' | 'scam' | 'fake_profile' | 'underage' | 'sexual_content' | 'spam' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
