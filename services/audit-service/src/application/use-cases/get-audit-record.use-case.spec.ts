import { AuditRecord } from '../../domain/entities/audit-record.entity';
import { AuditRecordNotFoundError } from '../../domain/errors/domain-error';
import { GetAuditRecordUseCase } from './get-audit-record.use-case';
import { envelope, InMemoryAuditRepository } from './__testing__/fakes';

describe('GetAuditRecordUseCase', () => {
  let repo: InMemoryAuditRepository;
  let useCase: GetAuditRecordUseCase;

  beforeEach(() => {
    repo = new InMemoryAuditRepository();
    useCase = new GetAuditRecordUseCase(repo);
  });

  it('returns a view for an existing record', async () => {
    repo.seed(
      AuditRecord.fromEnvelope(envelope(), new Date('2026-07-22T10:00:00.000Z')),
    );
    const view = await useCase.execute('evt-1');
    expect(view.eventId).toBe('evt-1');
    expect(view.actor.userId).toBe('user-9');
    expect(view.recordedAt).toBe('2026-07-22T10:00:00.000Z');
  });

  it('throws AuditRecordNotFoundError when absent', async () => {
    await expect(useCase.execute('missing')).rejects.toBeInstanceOf(
      AuditRecordNotFoundError,
    );
  });
});
