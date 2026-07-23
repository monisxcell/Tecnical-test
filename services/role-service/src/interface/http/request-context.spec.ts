import { Request } from 'express';
import { clientIpOf, traceIdOf } from './request-context';

describe('request-context', () => {
  it('reads the trace id from known correlation headers', () => {
    expect(
      traceIdOf({ headers: { 'x-request-id': 'r1' } } as unknown as Request),
    ).toBe('r1');
    expect(
      traceIdOf({ headers: { 'x-correlation-id': 'c1' } } as unknown as Request),
    ).toBe('c1');
    expect(traceIdOf({ headers: {} } as unknown as Request)).toBeNull();
  });

  it('reads the client ip, falling back to the socket', () => {
    expect(clientIpOf({ headers: {}, ip: '203.0.113.9' } as unknown as Request)).toBe(
      '203.0.113.9',
    );
    expect(
      clientIpOf({
        headers: {},
        socket: { remoteAddress: '10.0.0.1' },
      } as unknown as Request),
    ).toBe('10.0.0.1');
  });
});
