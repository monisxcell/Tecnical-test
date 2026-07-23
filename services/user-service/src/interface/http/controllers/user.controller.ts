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
import { CreateUserUseCase } from '../../../application/use-cases/create-user.use-case';
import { DeleteUserUseCase } from '../../../application/use-cases/delete-user.use-case';
import { GetUserUseCase } from '../../../application/use-cases/get-user.use-case';
import { ListUsersUseCase } from '../../../application/use-cases/list-users.use-case';
import { UpdateUserUseCase } from '../../../application/use-cases/update-user.use-case';
import { CreateUserRequestDto } from '../dto/create-user-request.dto';
import { ListUsersQueryDto } from '../dto/list-users-query.dto';
import { UpdateUserRequestDto } from '../dto/update-user-request.dto';
import { AdminGuard } from '../guards/admin.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../guards/jwt-auth.guard';
import { OwnershipOrAdminGuard } from '../guards/ownership-or-admin.guard';
import { clientIpOf, traceIdOf } from '../request-context';

/**
 * REST adapter for the User bounded context. Every route requires a valid
 * access token (JwtAuthGuard) and is rate-limited (ThrottlerGuard). Fine-grained
 * authorization (architecture doc 5.2) is layered on top:
 *
 * - `POST /`, `GET /` (list), `DELETE /:id` require an administrative role
 *   (AdminGuard).
 * - `GET /:id`, `PATCH /:id` allow an admin OR the owner of the profile
 *   (OwnershipOrAdminGuard): a plain user can only read/update their own
 *   profile, closing the Broken Access Control gap (OWASP A01).
 *
 * The authenticated caller (`req.auth.subject`) is propagated as the event
 * actor for audit non-repudiation, while the affected profile stays in the
 * event payload.
 */
@Controller('users')
@UseGuards(JwtAuthGuard, ThrottlerGuard)
export class UserController {
  constructor(
    private readonly createUser: CreateUserUseCase,
    private readonly getUser: GetUserUseCase,
    private readonly listUsers: ListUsersUseCase,
    private readonly updateUser: UpdateUserUseCase,
    private readonly deleteUser: DeleteUserUseCase,
  ) {}

  @Post()
  @UseGuards(AdminGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateUserRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.createUser.execute({
      id: dto.id,
      email: dto.email,
      name: dto.name,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  @Get()
  @UseGuards(AdminGuard)
  async list(@Query() query: ListUsersQueryDto) {
    return this.listUsers.execute({
      page: query.page,
      pageSize: query.pageSize,
      active: query.active,
    });
  }

  @Get(':id')
  @UseGuards(OwnershipOrAdminGuard)
  async getById(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.getUser.execute(id);
  }

  @Patch(':id')
  @UseGuards(OwnershipOrAdminGuard)
  async update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateUserRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.updateUser.execute({
      id,
      name: dto.name,
      active: dto.active,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }

  @Delete(':id')
  @UseGuards(AdminGuard)
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.deleteUser.execute({
      id,
      actorUserId: req.auth?.subject ?? null,
      ip: clientIpOf(req),
      traceId: traceIdOf(req),
    });
  }
}
