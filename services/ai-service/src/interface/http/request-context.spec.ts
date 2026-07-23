import { Request } from 'express';
import { bearerTokenOf, traceIdOf } from './request-context';

const req = (headers: Record<string, string>): Request =>
  ({ headers } as unknown as Request);

describe('request-context', () => {
  it('extracts the trace id from known correlation headers', () => {
    expect(traceIdOf(req({ 'x-request-id': 'a' }))).toBe('a');
    expect(traceIdOf(req({ 'x-trace-id': 'b' }))).toBe('b');
    expect(traceIdOf(req({ 'x-correlation-id': 'c' }))).toBe('c');
    expect(traceIdOf(req({}))).toBeNull();
  });

  it('extracts a bearer token', () => {
    expect(bearerTokenOf(req({ authorization: 'Bearer tok' }))).toBe('tok');
    expect(bearerTokenOf(req({ authorization: 'Basic tok' }))).toBeNull();
    expect(bearerTokenOf(req({}))).toBeNull();
  });
});
