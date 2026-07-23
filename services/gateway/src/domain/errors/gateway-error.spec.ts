import {
  InvalidTokenError,
  RouteNotFoundError,
  UpstreamServerError,
  UpstreamTimeoutError,
  UpstreamUnavailableError,
} from './gateway-error';

describe('gateway errors', () => {
  it('carry the expected status and code', () => {
    expect(new RouteNotFoundError('/x')).toMatchObject({
      status: 404,
      code: 'ROUTE_NOT_FOUND',
    });
    expect(new UpstreamUnavailableError('user')).toMatchObject({
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
    });
    expect(new UpstreamTimeoutError('ai')).toMatchObject({
      status: 504,
      code: 'UPSTREAM_TIMEOUT',
    });
    expect(new InvalidTokenError()).toMatchObject({
      status: 401,
      code: 'INVALID_TOKEN',
    });
  });

  it('UpstreamServerError preserves the downstream status', () => {
    const err = new UpstreamServerError('role', 502);
    expect(err.status).toBe(502);
    expect(err.code).toBe('UPSTREAM_SERVER_ERROR');
    expect(err.message).toContain('502');
  });

  it('UpstreamUnavailableError includes an optional detail', () => {
    expect(new UpstreamUnavailableError('user', 'circuit open').message).toContain(
      'circuit open',
    );
  });
});
