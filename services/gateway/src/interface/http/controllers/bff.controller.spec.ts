import { BffController } from './bff.controller';

describe('BffController', () => {
  it('propagates headers and returns the aggregated view', async () => {
    const aggregated = { user: { id: '1' }, roles: [], degraded: false, warnings: [] };
    const aggregate = { execute: jest.fn().mockResolvedValue(aggregated) } as never;
    const controller = new BffController(aggregate);

    const req = {
      id: 'trace-1', // edge-assigned correlation id
      headers: { authorization: 'Bearer t' },
      ip: '1.2.3.4',
      socket: {},
    } as never;

    const result = await controller.user('1', req);

    expect(result).toBe(aggregated);
    const [id, headers] = (aggregate as { execute: jest.Mock }).execute.mock.calls[0];
    expect(id).toBe('1');
    expect(headers.authorization).toBe('Bearer t');
    expect(headers['x-request-id']).toBe('trace-1');
  });
});
