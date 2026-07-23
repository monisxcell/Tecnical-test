import { AuditController } from './audit.controller';

describe('AuditController', () => {
  it('forwards list filters, mapping ISO date strings to Date', async () => {
    const listAudit = { execute: jest.fn().mockResolvedValue({ items: [], total: 0 }) };
    const getAudit = { execute: jest.fn() };
    const controller = new AuditController(listAudit as never, getAudit as never);

    await controller.list({
      page: 2,
      pageSize: 10,
      eventType: 'user.registered',
      producer: 'user-service',
      actorUserId: 'u-9',
      from: '2026-07-01T00:00:00.000Z',
      to: '2026-07-31T00:00:00.000Z',
    });

    expect(listAudit.execute).toHaveBeenCalledWith({
      page: 2,
      pageSize: 10,
      eventType: 'user.registered',
      producer: 'user-service',
      actorUserId: 'u-9',
      from: new Date('2026-07-01T00:00:00.000Z'),
      to: new Date('2026-07-31T00:00:00.000Z'),
    });
  });

  it('passes undefined dates when not provided', async () => {
    const listAudit = { execute: jest.fn().mockResolvedValue({}) };
    const controller = new AuditController(listAudit as never, { execute: jest.fn() } as never);
    await controller.list({});
    const arg = listAudit.execute.mock.calls[0][0];
    expect(arg.from).toBeUndefined();
    expect(arg.to).toBeUndefined();
  });

  it('fetches a single record by eventId', async () => {
    const getAudit = { execute: jest.fn().mockResolvedValue({ eventId: 'e1' }) };
    const controller = new AuditController({ execute: jest.fn() } as never, getAudit as never);
    const result = await controller.getByEventId('e1');
    expect(result).toEqual({ eventId: 'e1' });
    expect(getAudit.execute).toHaveBeenCalledWith('e1');
  });
});
