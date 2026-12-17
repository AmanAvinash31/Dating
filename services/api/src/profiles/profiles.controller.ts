import { Body, Controller, Delete, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ProfileDto } from './profile.dto';
import { ProfilesService } from './profiles.service';
import { PreferencesService } from './preferences.service';
import { PreferencesDto } from './preferences.dto';
import { MediaService } from './media.service';
import { PhotoUploadDto } from './media.dto';
import { FinalizePhotoUploadDto } from './photo-finalize.dto';

type AuthRequest = Request & { user: { sub: string } };

@Controller('profiles')
@UseGuards(JwtAuthGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService, private readonly preferences: PreferencesService, private readonly media: MediaService) {}

  @Get('me/preferences')
  getPreferences(@Req() request: AuthRequest) {
    return this.preferences.getMine(request.user.sub);
  }

  @Put('me/preferences')
  savePreferences(@Req() request: AuthRequest, @Body() dto: PreferencesDto) {
    return this.preferences.saveMine(request.user.sub, dto);
  }

  @Post('me/photos/upload-url')
  createPhotoUpload(@Req() request: AuthRequest, @Body() dto: PhotoUploadDto) {
    return this.media.createPhotoUpload(request.user.sub, dto);
  }

  @Post('me/photos/finalize')
  finalizePhotoUpload(@Req() request: AuthRequest, @Body() dto: FinalizePhotoUploadDto) {
    return this.media.finalizePhotoUpload(request.user.sub, dto.photoId);
  }


  @Get('me/photos')
  listMyPhotos(@Req() request: AuthRequest) {
    return this.media.listMyPhotos(request.user.sub);
  }

  @Put('me/photos/:photoId/primary')
  setPrimaryPhoto(@Req() request: AuthRequest, @Param('photoId') photoId: string) {
    return this.media.setPrimaryPhoto(request.user.sub, photoId);
  }

  @Delete('me/photos/:photoId')
  deletePhoto(@Req() request: AuthRequest, @Param('photoId') photoId: string) {
    return this.media.deletePhoto(request.user.sub, photoId);
  }

  @Get('me')
  getMine(@Req() request: AuthRequest) {
    return this.profiles.getMine(request.user.sub);
  }

  @Put('me')
  saveMine(@Req() request: AuthRequest, @Body() dto: ProfileDto) {
    return this.profiles.saveMine(request.user.sub, dto);
  }
}
