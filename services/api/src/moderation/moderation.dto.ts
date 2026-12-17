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


export class ReviewTrustRiskCaseDto {
  @IsUUID()
  caseId!: string;

  @IsIn(['investigating', 'cleared', 'actioned'])
  action!: 'investigating' | 'cleared' | 'actioned';

  @IsString()
  @MaxLength(1000)
  note!: string;
}

export class ReviewRiskCaseDto {
  @IsUUID()
  caseId!: string;

  @IsIn(['investigating', 'cleared', 'actioned'])
  decision!: 'investigating' | 'cleared' | 'actioned';

  @IsString()
  @MaxLength(1000)
  note!: string;
}
