import { buildDownstreamHeaders } from './proxy-headers';

describe('buildDownstreamHeaders', () => {
  it('preserves Authorization and injects correlation headers', () => {
    const headers = buildDownstreamHeaders(
      { authorization: 'Bearer t', 'content-type': 'application/json' },
      { traceId: 'trace-1', clientIp: '1.2.3.4' },
    );
    expect(headers.authorization).toBe('Bearer t');
    expect(headers['content-type']).toBe('application/json');
    expect(headers['x-request-id']).toBe('trace-1');
    expect(headers['x-forwarded-for']).toBe('1.2.3.4');
  });

  it('strips hop-by-hop and host/length headers', () => {
    const headers = buildDownstreamHeaders(
      {
        host: 'gateway',
        connection: 'keep-alive',
        'transfer-encoding': 'chunked',
        'content-length': '10',
      },
      { traceId: 't', clientIp: null },
    );
    expect(headers.host).toBeUndefined();
    expect(headers.connection).toBeUndefined();
    expect(headers['transfer-encoding']).toBeUndefined();
    // no client IP -> no forwarded-for
    expect(headers['x-forwarded-for']).toBeUndefined();
  });

  it('strips client-supplied forwarding/trust headers (anti-spoofing)', () => {
    const headers = buildDownstreamHeaders(
      {
        'x-forwarded-for': '9.9.9.9',
        'x-forwarded-host': 'evil.example',
        'x-forwarded-proto': 'https',
        'x-real-ip': '9.9.9.9',
      },
      { traceId: 't', clientIp: '1.1.1.1' },
    );
    // The spoofed chain is discarded and replaced by the single verified IP.
    expect(headers['x-forwarded-for']).toBe('1.1.1.1');
    expect(headers['x-real-ip']).toBe('1.1.1.1');
    expect(headers['x-forwarded-host']).toBeUndefined();
    expect(headers['x-forwarded-proto']).toBeUndefined();
  });

  it('joins multi-valued headers and sets content-length when a body is forwarded', () => {
    const headers = buildDownstreamHeaders(
      { 'x-multi': ['a', 'b'] },
      { traceId: 't', clientIp: null, contentLength: 42 },
    );
    expect(headers['x-multi']).toBe('a,b');
    expect(headers['content-length']).toBe('42');
  });
});
