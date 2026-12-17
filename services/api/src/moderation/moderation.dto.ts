import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ReviewPhotoDto {
  @IsUUID()
  photoId!: string;

  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ReviewUserReportDto {
  @IsUUID()
  reportId!: string;

  @IsIn(['triage', 'investigating', 'actioned', 'dismissed'])
  status!: 'triage' | 'investigating' | 'actioned' | 'dismissed';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  resolutionNote?: string;
}
