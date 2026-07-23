import { Request } from 'express';
import { traceIdOf } from './request-context';

function req(headers: Record<string, string>): Request {
  return { headers } as unknown as Request;
}

describe('traceIdOf', () => {
  it('reads x-request-id first', () => {
    expect(traceIdOf(req({ 'x-request-id': 'r1', 'x-trace-id': 't1' }))).toBe('r1');
  });

  it('falls back to x-trace-id then x-correlation-id', () => {
    expect(traceIdOf(req({ 'x-trace-id': 't1' }))).toBe('t1');
    expect(traceIdOf(req({ 'x-correlation-id': 'c1' }))).toBe('c1');
  });

  it('returns null when no correlation header is present', () => {
    expect(traceIdOf(req({}))).toBeNull();
  });
});
