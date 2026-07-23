import { IsJWT, IsOptional, IsString } from 'class-validator';

export class LogoutRequestDto {
  @IsOptional()
  @IsString()
  @IsJWT({ message: 'refreshToken must be a valid JWT' })
  refreshToken?: string;
}
