import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.login(dto);
    response.cookie('dating_refresh', result.refreshToken, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict', path: '/v1/auth', maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    return { accessToken: result.accessToken, tokenType: 'Bearer', expiresIn: 900 };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = request.cookies?.dating_refresh ?? request.headers['x-refresh-token'];
    const result = await this.auth.refresh(typeof token === 'string' ? token : '');
    response.cookie('dating_refresh', result.refreshToken, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict', path: '/v1/auth', maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    return { accessToken: result.accessToken, tokenType: 'Bearer', expiresIn: 900 };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token = request.cookies?.dating_refresh ?? request.headers['x-refresh-token'];
    await this.auth.logout(typeof token === 'string' ? token : '');
    response.clearCookie('dating_refresh', { httpOnly: true, sameSite: 'strict', path: '/v1/auth' });
  }
}
