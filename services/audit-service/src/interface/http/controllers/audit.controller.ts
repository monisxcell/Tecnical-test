import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { GetAuditRecordUseCase } from '../../../application/use-cases/get-audit-record.use-case';
import { ListAuditRecordsUseCase } from '../../../application/use-cases/list-audit-records.use-case';
import { ListAuditQueryDto } from '../dto/list-audit-query.dto';
import { AuditReaderGuard } from '../guards/audit-reader.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

/**
 * Read-only REST adapter over the audit history (CQRS query side, architecture
 * doc 4.3). There is no write endpoint: records only enter through the RabbitMQ
 * consumer. Every route requires a valid access token (JwtAuthGuard), an
 * auditor/admin role (AuditReaderGuard) and is rate-limited (ThrottlerGuard).
 */
@Controller('audit')
@UseGuards(JwtAuthGuard, AuditReaderGuard, ThrottlerGuard)
export class AuditController {
  constructor(
    private readonly listAudit: ListAuditRecordsUseCase,
    private readonly getAudit: GetAuditRecordUseCase,
  ) {}

  @Get()
  async list(@Query() query: ListAuditQueryDto) {
    return this.listAudit.execute({
      page: query.page,
      pageSize: query.pageSize,
      eventType: query.eventType,
      producer: query.producer,
      actorUserId: query.actorUserId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
  }

  @Get(':eventId')
  async getByEventId(@Param('eventId') eventId: string) {
    return this.getAudit.execute(eventId);
  }
}
