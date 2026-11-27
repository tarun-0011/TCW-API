
import {
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';

import { AuthGuard } from '../identity/auth/auth.guard.js';
import { ActiveAccountGuard } from '../identity/auth/active-account.guard.js';
import { RolesGuard } from '../identity/auth/roles.guard.js';
import { Roles } from '../identity/auth/roles.decorator.js';
import { CurrentUser } from '../identity/auth/current-user.decorator.js';
import { AnalyticsService } from './analytics.service.js';

import type { AuthenticatedUser } from '../identity/auth/supabase-jwt.verifier.js';

@ApiTags('admin-analytics')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('api/v1/admin/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get analytics overview (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Analytics overview' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async getOverview(
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.analyticsService.getOverview(user.id);
  }

  @Get('inventory')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get inventory analytics (ADMIN)' })
  @ApiResponse({ status: 200, description: 'Inventory analytics' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async getInventory(
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.analyticsService.getInventory(user.id);
  }
}
