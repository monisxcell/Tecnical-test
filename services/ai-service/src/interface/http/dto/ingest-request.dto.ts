import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class IngestDocumentDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  id?: string;

  @IsString()
  @MinLength(1, { message: 'text must not be empty' })
  @MaxLength(20000, { message: 'text is too large (max 20000 characters)' })
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  source?: string;
}

export class IngestRequestDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => IngestDocumentDto)
  documents!: IngestDocumentDto[];
}
