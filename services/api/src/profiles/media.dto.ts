import { IsIn, IsInt, IsString, Max, Min } from 'class-validator';

export class PhotoUploadDto {
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  contentType!: string;

  @IsInt()
  @Min(1)
  @Max(10485760)
  byteSize!: number;
}
