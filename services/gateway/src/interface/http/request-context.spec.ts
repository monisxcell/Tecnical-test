import { Request } from 'express';
import { clientIpOf, traceIdOf } from './request-context';

describe('traceIdOf', () => {
  it('reuses the edge-assigned request id (from the logger)', () => {
    const req = { id: 'edge-1', headers: {} } as unknown as Request;
    expect(traceIdOf(req)).toBe('edge-1');
  });

  it('ignores a client-supplied x-request-id (anti-spoofing)', () => {
    const req = {
      headers: { 'x-request-id': 'client-spoof' },
    } as unknown as Request;
    const id = traceIdOf(req);
    expect(id).not.toBe('client-spoof');
    expect(id).toMatch(/[0-9a-f-]{36}/);
  });

  it('mints a uuid when no id is present', () => {
    const req = { headers: {} } as unknown as Request;
    expect(traceIdOf(req)).toMatch(/[0-9a-f-]{36}/);
  });
});

describe('clientIpOf', () => {
  it('prefers req.ip', () => {
    const req = { ip: '1.2.3.4', socket: {} } as unknown as Request;
    expect(clientIpOf(req)).toBe('1.2.3.4');
  });

  it('falls back to the socket remote address', () => {
    const req = {
      socket: { remoteAddress: '5.6.7.8' },
    } as unknown as Request;
    expect(clientIpOf(req)).toBe('5.6.7.8');
  });
});
