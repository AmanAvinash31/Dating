import { IsUUID } from 'class-validator';

export class FinalizePhotoUploadDto {
  @IsUUID()
  photoId!: string;
}
