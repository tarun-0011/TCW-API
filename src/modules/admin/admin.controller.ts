
import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  UseGuards,
  Body,
  Param,
  Query,
  ForbiddenException,
  Req,
  BadRequestException,
} from '@nestjs/common';
import type { Request } from 'express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { timingSafeEqual } from 'crypto';

import { AuthGuard } from '../identity/auth/auth.guard.js';
import { ActiveAccountGuard } from '../identity/auth/active-account.guard.js';
import { RolesGuard } from '../identity/auth/roles.guard.js';
import { Roles } from '../identity/auth/roles.decorator.js';
import { CurrentUser } from '../identity/auth/current-user.decorator.js';
import { AdminService } from './admin.service.js';
import {
  ChangeStatusDto,
  AssignRoleDto,
  UserListQueryDto,
  BootstrapDto,
} from './dto/admin.dto.js';
import { UuidValidationPipe } from '../../common/pipes/uuid-validation.pipe.js';
import { RoleValidationPipe } from '../../common/pipes/role-validation.pipe.js';

import type { AuthenticatedUser } from '../identity/auth/supabase-jwt.verifier.js';

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

@ApiTags('admin')
@ApiBearerAuth('supabase-access-token')
@UseGuards(ThrottlerGuard)
@Controller('api/v1/admin/users')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN', 'SUPPORT')
  @ApiOperation({ summary: 'List/search users (ADMIN, SUPPORT)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiResponse({ status: 200, description: 'User list' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async listUsers(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: UserListQueryDto,
  ) {
    return this.adminService.listUsers(query, user.id);
  }

  @Get(':id')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN', 'SUPPORT')
  @ApiOperation({ summary: 'Retrieve user details (ADMIN, SUPPORT)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, description: 'User details' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getUserDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
  ) {
    return this.adminService.getUserDetail(id, user.id);
  }

  @Patch(':id/status')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Change account status (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: ChangeStatusDto })
  @ApiResponse({ status: 200, description: 'Status changed' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async changeStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: ChangeStatusDto,
  ) {
    return this.adminService.changeStatus(id, dto, user.id);
  }

  @Get(':id/roles')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN', 'SUPPORT')
  @ApiOperation({ summary: 'Retrieve assigned roles (ADMIN, SUPPORT)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, description: 'Assigned roles' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getUserRoles(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
  ) {
    return this.adminService.getUserRoles(id, user.id);
  }

  @Post(':id/roles')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Assign a role to a user (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: AssignRoleDto })
  @ApiResponse({ status: 200, description: 'Role assigned' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'User or role not found' })
  async assignRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Body() dto: AssignRoleDto,
  ) {
    return this.adminService.assignRole(id, dto, user.id);
  }

  @Delete(':id/roles/:role')
  @Throttle({ medium: {} })
  @UseGuards(AuthGuard, ActiveAccountGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Remove a role from a user (ADMIN)' })
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'role', type: String, enum: ['CUSTOMER', 'SUPPORT', 'ADMIN'] })
  @ApiResponse({ status: 200, description: 'Role removed' })
  @ApiResponse({ status: 401, description: 'Missing or invalid token' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'User or role not found' })
  async removeRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidValidationPipe()) id: string,
    @Param('role', new RoleValidationPipe()) role: string,
  ) {
    return this.adminService.removeRole(id, role, user.id);
  }
}

@ApiTags('admin')
@ApiBearerAuth('admin-bootstrap-token')
@UseGuards(ThrottlerGuard)
@Controller('api/v1/admin/bootstrap')
export class AdminBootstrapController {
  constructor(private readonly adminService: AdminService) {}

  @Post()
  @Throttle({ short: {} })
  @ApiOperation({ summary: 'Bootstrap first administrator (one-time)' })
  @ApiResponse({ status: 200, description: 'Admin bootstrapped' })
  @ApiResponse({ status: 403, description: 'Invalid or missing bootstrap token' })
  async bootstrap(
    @Req() req: Request,
    @Body() dto: BootstrapDto,
  ) {
    const token = req.headers['x-admin-bootstrap-token'] as
      | string
      | undefined;
    const expected = process.env.ADMIN_BOOTSTRAP_TOKEN;

    if (!expected) {
      throw new ForbiddenException('Invalid or missing bootstrap token');
    }

    const expectedBuf = Buffer.from(expected, 'utf8');
    const tokenBuf = token ? Buffer.from(token, 'utf8') : Buffer.alloc(0);

    if (expectedBuf.length !== tokenBuf.length || !timingSafeEqual(expectedBuf, tokenBuf)) {
      throw new ForbiddenException('Invalid or missing bootstrap token');
    }

    const bootstrapTargetUserId = process.env.BOOTSTRAP_TARGET_USER_ID;

    // Manual UUID validation as fallback for ValidationPipe
    if (!dto.userId || !UUID_REGEX.test(dto.userId)) {
      throw new BadRequestException('Invalid or missing userId');
    }

    return this.adminService.bootstrapAdmin(dto.userId, null, bootstrapTargetUserId);
  }
}
