
import {
  Controller,
  Get,
  Patch,
  UseGuards,
  Body,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiBody,
} from '@nestjs/swagger';

import { AuthGuard } from '../auth/auth.guard.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ProfilesService } from './profiles.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

import type { AuthenticatedUser } from '../auth/supabase-jwt.verifier.js';

@ApiTags('auth')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('auth/me')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Retrieve or provision current customer profile' })
  @ApiResponse({ status: 200, description: 'Customer profile' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.profilesService.getOrCreateProfile(user.id);
  }

  @Patch()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard)
  @ApiOperation({ summary: 'Update current customer profile' })
  @ApiBody({ type: UpdateProfileDto })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Account not active' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profilesService.updateProfile(user.id, dto);
  }
}
