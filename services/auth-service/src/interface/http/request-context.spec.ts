import { Request } from 'express';
import { clientIpOf, traceIdOf } from './request-context';

const req = (partial: Partial<Request>): Request => partial as Request;

describe('request-context', () => {
  describe('traceIdOf', () => {
    it('reads x-request-id first', () => {
      expect(traceIdOf(req({ headers: { 'x-request-id': 'r1' } }))).toBe('r1');
    });
    it('falls back to x-trace-id then x-correlation-id', () => {
      expect(traceIdOf(req({ headers: { 'x-trace-id': 't1' } }))).toBe('t1');
      expect(
        traceIdOf(req({ headers: { 'x-correlation-id': 'c1' } })),
      ).toBe('c1');
    });
    it('returns null when absent', () => {
      expect(traceIdOf(req({ headers: {} }))).toBeNull();
    });
  });

  describe('clientIpOf', () => {
    it('uses req.ip (derived by Express trust proxy), not the raw header', () => {
      expect(
        clientIpOf(
          req({
            headers: { 'x-forwarded-for': '1.2.3.4' },
            ip: '198.51.100.2',
          }),
        ),
      ).toBe('198.51.100.2');
    });
    it('falls back to socket remote address', () => {
      expect(
        clientIpOf(
          req({ headers: {}, socket: { remoteAddress: '192.0.2.3' } as any }),
        ),
      ).toBe('192.0.2.3');
    });
  });
});
