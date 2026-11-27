
import {
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';

import { AuthGuard } from './auth.guard.js';
import { ActiveAccountGuard } from './active-account.guard.js';
import { RolesGuard } from './roles.guard.js';
import { Roles } from './roles.decorator.js';
import { CurrentUser } from './current-user.decorator.js';

import type { AuthenticatedUser } from './supabase-jwt.verifier.js';

@ApiTags('auth')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {

  @Get('identity')
  @Throttle({ short: {} })
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Return verified JWT identity' })
  @ApiResponse({ status: 200, description: 'Authenticated user identity' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  getIdentity(@CurrentUser() user: AuthenticatedUser) {
    return {
      authenticated: true,
      userId: user.id,
      email: user.email ?? null,
      phone: user.phone ?? null,
    };
  }

  @Get('protected-test')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard)
  @ApiOperation({ summary: 'Test active-account protection' })
  @ApiResponse({ status: 200, description: 'Access granted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Account not active' })
  protectedTest() {
    return {
      message: 'Access granted',
    };
  }

  @Get('admin-test')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Test administrator authorization' })
  @ApiResponse({ status: 200, description: 'Admin access granted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  adminTest() {
    return {
      message: 'Admin access granted',
    };
  }
}
