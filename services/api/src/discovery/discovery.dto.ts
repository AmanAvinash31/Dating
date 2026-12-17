import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class DiscoveryQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(36)
  cursor?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

export class SwipeDto {
  @IsUUID()
  targetUserId!: string;

  @IsIn(['like', 'pass'])
  action!: 'like' | 'pass';
}
