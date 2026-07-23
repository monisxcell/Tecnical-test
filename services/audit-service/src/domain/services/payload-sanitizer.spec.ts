import {
  isSensitiveKey,
  REDACTED,
  sanitizePayload,
  TRUNCATED,
} from './payload-sanitizer';

describe('isSensitiveKey', () => {
  it.each([
    'password',
    'passWord',
    'user_password',
    'pwd',
    'secret',
    'clientSecret',
    'token',
    'accessToken',
    'refresh_token',
    'authorization',
    'apiKey',
    'api-key',
    'ssn',
    'creditCard',
    'cardNumber',
    'cvv',
    'privateKey',
  ])('flags %s as sensitive', (key) => {
    expect(isSensitiveKey(key)).toBe(true);
  });

  it.each(['email', 'userId', 'name', 'roleId', 'ip', 'author'])(
    'does not flag %s',
    (key) => {
      expect(isSensitiveKey(key)).toBe(false);
    },
  );
});

describe('sanitizePayload', () => {
  it('redacts sensitive keys at the top level', () => {
    const out = sanitizePayload({ userId: 'u1', password: 'hunter2', token: 'abc' });
    expect(out).toEqual({ userId: 'u1', password: REDACTED, token: REDACTED });
  });

  it('redacts sensitive keys nested in objects and arrays', () => {
    const out = sanitizePayload({
      user: { name: 'Ada', accessToken: 'xyz' },
      items: [{ secret: 's', label: 'ok' }],
    });
    expect(out).toEqual({
      user: { name: 'Ada', accessToken: REDACTED },
      items: [{ secret: REDACTED, label: 'ok' }],
    });
  });

  it('leaves non-sensitive scalar values untouched', () => {
    const out = sanitizePayload({ count: 3, active: true, ratio: 1.5, note: null });
    expect(out).toEqual({ count: 3, active: true, ratio: 1.5, note: null });
  });

  it('truncates content deeper than the max depth', () => {
    const deep = { a: { b: { c: { d: 'too-deep' } } } };
    const out = sanitizePayload(deep, 2);
    // depth 0: a, depth 1: b, depth 2 -> truncated
    expect(out).toEqual({ a: { b: TRUNCATED } });
  });

  it('keeps a deep scalar as-is when the boundary value is not an object', () => {
    const out = sanitizePayload({ a: { b: 'leaf' } }, 1);
    expect(out).toEqual({ a: TRUNCATED });
  });

  it('does not mutate the original payload', () => {
    const original = { password: 'p', nested: { token: 't' } };
    sanitizePayload(original);
    expect(original).toEqual({ password: 'p', nested: { token: 't' } });
  });
});
