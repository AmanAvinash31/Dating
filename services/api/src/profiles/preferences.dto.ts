import { IsArray, IsInt, IsOptional, IsString, Max, Min, ArrayMaxSize, ArrayUnique, Matches } from 'class-validator';

export class PreferencesDto {
  @IsOptional()
  @IsInt()
  @Min(18)
  @Max(99)
  minAge?: number;

  @IsOptional()
  @IsInt()
  @Min(18)
  @Max(99)
  maxAge?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  maxDistanceKm?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/^[a-z_]{2,32}$/, { each: true })
  interestedIn?: string[];

  @IsOptional()
  showMe?: boolean;
}
