import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class QueryRequestDto {
  @IsString()
  @MinLength(1, { message: 'query must not be empty' })
  @MaxLength(2000, { message: 'query must be at most 2000 characters' })
  query!: string;

  /** Optional override of the number of context chunks to retrieve. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  topK?: number;
}
