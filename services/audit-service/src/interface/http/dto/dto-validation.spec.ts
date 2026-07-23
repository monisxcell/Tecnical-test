import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListAuditQueryDto } from './list-audit-query.dto';

function errorsFor(payload: object): string[] {
  const dto = plainToInstance(ListAuditQueryDto, payload);
  return validateSync(dto).flatMap((e) => Object.keys(e.constraints ?? {}));
}

describe('ListAuditQueryDto', () => {
  it('accepts an empty query', () => {
    expect(errorsFor({})).toHaveLength(0);
  });

  it('coerces and accepts numeric pagination params', () => {
    const dto = plainToInstance(ListAuditQueryDto, { page: '2', pageSize: '10' });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.page).toBe(2);
  });

  it('accepts valid filters and ISO dates', () => {
    expect(
      errorsFor({
        eventType: 'user.registered',
        producer: 'user-service',
        actorUserId: 'u-9',
        from: '2026-07-01T00:00:00.000Z',
        to: '2026-07-31T00:00:00.000Z',
      }),
    ).toHaveLength(0);
  });

  it('rejects a pageSize above the maximum', () => {
    expect(errorsFor({ pageSize: '9999' })).toContain('max');
  });

  it('rejects a non-ISO date', () => {
    expect(errorsFor({ from: 'yesterday' })).toContain('isIso8601');
  });

  it('rejects an over-long free-text filter', () => {
    expect(errorsFor({ eventType: 'x'.repeat(200) })).toContain('maxLength');
  });
});
