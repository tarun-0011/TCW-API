
import {
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
  Matches,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

// Reserved usernames that customers may not claim.
const RESERVED_USERNAMES = new Set([
  'admin',
  'support',
  'system',
  'api',
]);

export function isReservedUsername(value: string): boolean {
  return RESERVED_USERNAMES.has(value.toLowerCase());
}

export class UpdateProfileDto {
  @ApiPropertyOptional({
    description: 'Username (3-20 chars, letters/numbers/underscores, lowercase)',
    maxLength: 20,
    minLength: 3,
    example: 'jane_doe',
  })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Username must be at least 3 characters.' })
  @MaxLength(20, { message: 'Username must be at most 20 characters.' })
  @Matches(/^[a-z0-9_]+$/, {
    message:
      'Username may only contain lowercase letters, numbers and underscores.',
  })
  username?: string;

  @ApiPropertyOptional({ description: 'Display name', maxLength: 100, example: 'Jane Doe' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  displayName?: string;

  @ApiPropertyOptional({ description: 'Avatar image URL', maxLength: 500, example: 'https://example.com/avatar.jpg' })
  @IsOptional()
  @IsString()
  @IsUrl({ require_tld: false, require_protocol: true })
  @MaxLength(500)
  avatarUrl?: string;
}
