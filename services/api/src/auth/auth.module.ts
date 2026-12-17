import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

@Module({
  imports: [JwtModule.register({
    secret: process.env.JWT_ACCESS_SECRET,
    signOptions: { expiresIn: '15m', issuer: 'dating-api', audience: 'dating-mobile' },
  })],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
