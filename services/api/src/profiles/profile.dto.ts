import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class ProfileDto {
  @IsString()
  @Length(1, 60)
  displayName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  genderIdentity?: string;

  @IsOptional()
  @IsIn(['discoverable', 'hidden'])
  visibility?: 'discoverable' | 'hidden';
}
