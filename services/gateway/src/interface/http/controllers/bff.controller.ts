import { Controller, Get, Param, Req } from '@nestjs/common';
import { Request } from 'express';
import {
  AggregatedUser,
  AggregateUserUseCase,
} from '../../../application/use-cases/aggregate-user.use-case';
import { buildDownstreamHeaders } from '../proxy-headers';
import { clientIpOf, traceIdOf } from '../request-context';

/**
 * Backend-for-frontend aggregation endpoints. These compose data from several
 * services into a single view so the SPA makes one call instead of orchestrating
 * downstream topology itself (architecture doc 2.4). Registered ahead of the
 * catch-all proxy so `/api/bff/*` is handled locally.
 */
@Controller('api/bff')
export class BffController {
  constructor(private readonly aggregate: AggregateUserUseCase) {}

  /**
   * Combined user view: profile (user-service) + assigned roles (role-service).
   * Tolerates partial failure — see {@link AggregateUserUseCase}. The bearer
   * token is propagated so each service applies its own authorization.
   */
  @Get('users/:id')
  async user(
    @Param('id') id: string,
    @Req() request: Request,
  ): Promise<AggregatedUser> {
    const headers = buildDownstreamHeaders(request.headers, {
      traceId: traceIdOf(request),
      clientIp: clientIpOf(request),
    });
    return this.aggregate.execute(id, headers);
  }
}
