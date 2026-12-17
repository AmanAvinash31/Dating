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
