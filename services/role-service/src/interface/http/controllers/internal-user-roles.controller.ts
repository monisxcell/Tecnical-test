import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ListUserRolesUseCase } from '../../../application/use-cases/list-user-roles.use-case';
import { InternalApiKeyGuard } from '../guards/internal-api-key.guard';

export interface InternalUserRolesResponse {
  userId: string;
  roles: string[];
}

/**
 * Internal service-to-service endpoint that returns the role NAMES assigned to a
 * user. Unlike the admin-only `/api/users/:userId/roles`, this route is
 * authenticated with the shared `INTERNAL_API_KEY` (not a JWT) so auth-service
 * can resolve roles while issuing a token — before any admin exists (solves the
 * first-admin bootstrap problem). Not routed through the gateway; kept off the
 * `/api` prefix on purpose.
 */
@Controller('internal/users/:userId/roles')
@UseGuards(InternalApiKeyGuard)
export class InternalUserRolesController {
  constructor(private readonly listUserRoles: ListUserRolesUseCase) {}

  @Get()
  async list(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
  ): Promise<InternalUserRolesResponse> {
    const result = await this.listUserRoles.execute(userId);
    return { userId: result.userId, roles: result.roles.map((r) => r.name) };
  }
}
