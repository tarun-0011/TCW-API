
import { IsOptional, IsString, IsIn, IsInt, Min, Max, MaxLength, IsUUID, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const ALLOWED_ROLES = ['CUSTOMER', 'SUPPORT', 'ADMIN'] as const;
export type AllowedRole = (typeof ALLOWED_ROLES)[number];

export class ChangeStatusDto {
  @ApiProperty({ description: 'New account status', enum: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'], example: 'SUSPENDED' })
  @IsString()
  @IsIn(['ACTIVE', 'SUSPENDED', 'DEACTIVATED'])
  status: string;
}

export class AssignRoleDto {
  @ApiProperty({ description: 'Role to assign', enum: ALLOWED_ROLES, example: 'SUPPORT' })
  @IsString()
  @IsIn(ALLOWED_ROLES)
  role: string;
}

export class UserListQueryDto {
  @ApiPropertyOptional({ description: 'Page number', default: 1, minimum: 1, type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20, minimum: 1, maximum: 100, type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ description: 'Search by display name or ID', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: number;
}

export class BootstrapDto {
  @ApiProperty({ description: 'Target user UUID', format: 'uuid', example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsNotEmpty()
  @IsUUID()
  userId: string;
}
