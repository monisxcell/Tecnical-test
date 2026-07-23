import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Request } from 'express';
import { LoginUseCase } from '../../../application/use-cases/login.use-case';
import { LogoutUseCase } from '../../../application/use-cases/logout.use-case';
import { RefreshTokenUseCase } from '../../../application/use-cases/refresh-token.use-case';
import { RegisterUseCase } from '../../../application/use-cases/register.use-case';
import { LoginRequestDto } from '../dto/login-request.dto';
import { LogoutRequestDto } from '../dto/logout-request.dto';
import { RefreshRequestDto } from '../dto/refresh-request.dto';
import { RegisterRequestDto } from '../dto/register-request.dto';
import {
  AccessTokenGuard,
  AuthenticatedRequest,
} from '../guards/access-token.guard';
import { clientIpOf, traceIdOf } from '../request-context';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerUseCase: RegisterUseCase,
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshUseCase: RefreshTokenUseCase,
    private readonly logoutUseCase: LogoutUseCase,
  ) {}

  // Rate-limited: the Argon2 hash is deliberately expensive, so unthrottled
  // registration is a DoS vector and an account-spam vector.
  @Post('register')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  async register(@Body() dto: RegisterRequestDto, @Req() req: Request) {
    return this.registerUseCase.execute({
      email: dto.email,
      password: dto.password,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  // Stricter rate limiting on login to blunt brute-force / credential stuffing.
  @Post('login')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginRequestDto, @Req() req: Request) {
    return this.loginUseCase.execute({
      email: dto.email,
      password: dto.password,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  @Post('refresh')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() dto: RefreshRequestDto, @Req() req: Request) {
    return this.refreshUseCase.execute({
      refreshToken: dto.refreshToken,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  @Post('logout')
  @UseGuards(AccessTokenGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Body() dto: LogoutRequestDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    await this.logoutUseCase.execute({
      accessToken: req.accessToken as string,
      refreshToken: dto.refreshToken ?? null,
    });
  }
}
