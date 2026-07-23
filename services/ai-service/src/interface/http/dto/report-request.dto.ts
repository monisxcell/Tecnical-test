import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ReportRequestDto {
  /** Free-form reporting instruction; defaults to a base-summary if omitted. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  request?: string;
}
