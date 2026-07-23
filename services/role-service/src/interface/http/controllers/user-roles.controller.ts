import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AssignRoleUseCase } from '../../../application/use-cases/assign-role.use-case';
import { ListUserRolesUseCase } from '../../../application/use-cases/list-user-roles.use-case';
import { RevokeRoleUseCase } from '../../../application/use-cases/revoke-role.use-case';
import { AdminGuard } from '../guards/admin.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../guards/jwt-auth.guard';
import { clientIpOf, traceIdOf } from '../request-context';

/**
 * REST adapter for user-role assignments. Assign/revoke are administrative,
 * rate-limited mutations that emit `role.assigned` / `role.revoked`. Listing a
 * user's roles is administrative too (it exposes another user's authorization
 * state). All routes require a valid access token.
 */
@Controller('users/:userId/roles')
@UseGuards(JwtAuthGuard, AdminGuard)
export class UserRolesController {
  constructor(
    private readonly assignRole: AssignRoleUseCase,
    private readonly revokeRole: RevokeRoleUseCase,
    private readonly listUserRoles: ListUserRolesUseCase,
  ) {}

  @Get()
  async list(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
  ) {
    return this.listUserRoles.execute(userId);
  }

  @Post(':roleId')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.CREATED)
  async assign(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Param('roleId', new ParseUUIDPipe({ version: '4' })) roleId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.assignRole.execute({
      userId,
      roleId,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  @Delete(':roleId')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  async revoke(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Param('roleId', new ParseUUIDPipe({ version: '4' })) roleId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.revokeRole.execute({
      userId,
      roleId,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }
}
