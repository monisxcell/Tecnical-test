import { Request } from 'express';
import { clientIpOf, traceIdOf } from './request-context';

describe('request-context', () => {
  it('reads the trace id from known correlation headers', () => {
    expect(
      traceIdOf({ headers: { 'x-request-id': 'a' } } as unknown as Request),
    ).toBe('a');
    expect(
      traceIdOf({ headers: { 'x-trace-id': 'b' } } as unknown as Request),
    ).toBe('b');
    expect(
      traceIdOf({
        headers: { 'x-correlation-id': 'c' },
      } as unknown as Request),
    ).toBe('c');
    expect(traceIdOf({ headers: {} } as unknown as Request)).toBeNull();
  });

  it('derives the client ip from req.ip then the socket', () => {
    expect(clientIpOf({ ip: '1.2.3.4' } as unknown as Request)).toBe('1.2.3.4');
    expect(
      clientIpOf({
        socket: { remoteAddress: '5.6.7.8' },
      } as unknown as Request),
    ).toBe('5.6.7.8');
    expect(clientIpOf({} as unknown as Request)).toBeNull();
  });
});
