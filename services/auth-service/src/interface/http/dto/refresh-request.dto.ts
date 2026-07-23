import { IsJWT, IsString } from 'class-validator';

export class RefreshRequestDto {
  @IsString()
  @IsJWT({ message: 'refreshToken must be a valid JWT' })
  refreshToken!: string;
}
