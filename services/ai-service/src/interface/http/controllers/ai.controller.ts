import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import { GenerateUserReportUseCase } from '../../../application/use-cases/generate-user-report.use-case';
import { GetMetricsUseCase } from '../../../application/use-cases/get-metrics.use-case';
import { IngestDocumentsUseCase } from '../../../application/use-cases/ingest-documents.use-case';
import { QueryAgentUseCase } from '../../../application/use-cases/query-agent.use-case';
import { IngestRequestDto } from '../dto/ingest-request.dto';
import { QueryRequestDto } from '../dto/query-request.dto';
import { ReportRequestDto } from '../dto/report-request.dto';
import { IngestRolesGuard } from '../guards/ingest-roles.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../guards/jwt-auth.guard';
import { bearerTokenOf, traceIdOf } from '../request-context';

/**
 * REST adapter for the Knowledge/AI bounded context. Every route requires a
 * valid access token (JwtAuthGuard) and is rate-limited (ThrottlerGuard) since
 * LLM calls are costly. The gateway routes `/api/ai/*` here.
 *
 * - POST /query         : RAG question answering over the knowledge base.
 * - POST /ingest        : embedding pipeline (documents -> Qdrant); curator role.
 * - POST /reports/users : user-service integration -> Claude report.
 * - GET  /metrics       : aggregated latency / token cost / grounding.
 *
 * A dedicated, stricter throttler ('ingest') applies only to /ingest; every
 * other route uses the default throttler. Class-level SkipThrottle disables the
 * ingest limiter everywhere, and the /ingest handler re-enables it while
 * skipping the default one.
 */
@Controller('ai')
@UseGuards(JwtAuthGuard, ThrottlerGuard)
@SkipThrottle({ ingest: true })
export class AiController {
  constructor(
    private readonly queryAgent: QueryAgentUseCase,
    private readonly ingestDocuments: IngestDocumentsUseCase,
    private readonly generateReport: GenerateUserReportUseCase,
    private readonly getMetrics: GetMetricsUseCase,
  ) {}

  @Post('query')
  @HttpCode(HttpStatus.OK)
  async query(@Body() dto: QueryRequestDto, @Req() req: AuthenticatedRequest) {
    return this.queryAgent.execute({
      query: dto.query,
      topK: dto.topK,
      traceId: traceIdOf(req),
    });
  }

  @Post('ingest')
  @UseGuards(IngestRolesGuard)
  @SkipThrottle({ ingest: false, default: true })
  @HttpCode(HttpStatus.CREATED)
  async ingest(@Body() dto: IngestRequestDto) {
    return this.ingestDocuments.execute(dto.documents);
  }

  @Post('reports/users')
  @HttpCode(HttpStatus.OK)
  async report(@Body() dto: ReportRequestDto, @Req() req: AuthenticatedRequest) {
    const bearerToken = bearerTokenOf(req);
    if (!bearerToken) {
      // Guard guarantees a token, but the report needs the raw string to
      // propagate it downstream to user-service.
      throw new UnauthorizedException('Missing bearer token');
    }
    return this.generateReport.execute({
      request: dto.request,
      caller: { bearerToken, traceId: traceIdOf(req) },
    });
  }

  @Get('metrics')
  metrics() {
    return this.getMetrics.execute();
  }
}
