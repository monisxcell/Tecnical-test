import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { CreateRoleUseCase } from '../../../application/use-cases/create-role.use-case';
import { DeleteRoleUseCase } from '../../../application/use-cases/delete-role.use-case';
import { GetRoleUseCase } from '../../../application/use-cases/get-role.use-case';
import { ListRolesUseCase } from '../../../application/use-cases/list-roles.use-case';
import { UpdateRoleUseCase } from '../../../application/use-cases/update-role.use-case';
import { CreateRoleRequestDto } from '../dto/create-role-request.dto';
import { ListRolesQueryDto } from '../dto/list-roles-query.dto';
import { UpdateRoleRequestDto } from '../dto/update-role-request.dto';
import { AdminGuard } from '../guards/admin.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../guards/jwt-auth.guard';
import { clientIpOf, traceIdOf } from '../request-context';

/**
 * REST adapter for the role catalog. Every route requires a valid access token
 * (JwtAuthGuard). Reads are available to any authenticated caller; mutations
 * additionally require an administrative role (AdminGuard) and are rate-limited
 * (ThrottlerGuard) to blunt abuse (architecture doc 5.2 / 5.3).
 */
@Controller('roles')
@UseGuards(JwtAuthGuard)
export class RoleController {
  constructor(
    private readonly createRole: CreateRoleUseCase,
    private readonly getRole: GetRoleUseCase,
    private readonly listRoles: ListRolesUseCase,
    private readonly updateRole: UpdateRoleUseCase,
    private readonly deleteRole: DeleteRoleUseCase,
  ) {}

  @Post()
  @UseGuards(AdminGuard, ThrottlerGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateRoleRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.createRole.execute({
      name: dto.name,
      description: dto.description,
      permissions: dto.permissions,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  @Get()
  async list(@Query() query: ListRolesQueryDto) {
    return this.listRoles.execute({
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(':id')
  async getById(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.getRole.execute(id);
  }

  @Patch(':id')
  @UseGuards(AdminGuard, ThrottlerGuard)
  async update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateRoleRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.updateRole.execute({
      id,
      description: dto.description,
      permissions: dto.permissions,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  @Delete(':id')
  @UseGuards(AdminGuard, ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.deleteRole.execute({
      id,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }
}
