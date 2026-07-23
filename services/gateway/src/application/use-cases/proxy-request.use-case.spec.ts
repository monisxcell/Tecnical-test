import {
  UpstreamServerError,
  UpstreamTimeoutError,
  UpstreamUnavailableError,
} from '../../domain/errors/gateway-error';
import { CircuitOpenError } from '../ports/circuit-breaker.port';
import { ProxyRequestUseCase } from './proxy-request.use-case';
import {
  FakeHttpClient,
  FakeLogger,
  PassthroughBreakerRegistry,
  RejectingBreakerRegistry,
  response,
} from './__testing__/fakes';

const baseParams = {
  service: 'user',
  url: 'http://user:3000/api/users/1',
  headers: { authorization: 'Bearer x' },
  timeoutMs: 1000,
  retries: 2,
  retryBackoffMs: 10,
};

describe('ProxyRequestUseCase', () => {
  const noSleep = () => Promise.resolve();

  it('forwards the request and returns the upstream response', async () => {
    const http = new FakeHttpClient().queue(response(200, { id: '1' }));
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
    );

    const res = await useCase.execute({ ...baseParams, method: 'GET' });

    expect(res.status).toBe(200);
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0].headers.authorization).toBe('Bearer x');
    expect(http.calls[0].url).toBe(baseParams.url);
  });

  it('retries idempotent GET on transient failure and eventually succeeds', async () => {
    const http = new FakeHttpClient().queue(
      new UpstreamUnavailableError('user'),
      response(200, { ok: true }),
    );
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
    );

    const res = await useCase.execute({ ...baseParams, method: 'GET' });

    expect(res.status).toBe(200);
    expect(http.calls).toHaveLength(2);
  });

  it('does NOT retry non-idempotent POST', async () => {
    const http = new FakeHttpClient().queue(new UpstreamUnavailableError('user'));
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
    );

    await expect(
      useCase.execute({ ...baseParams, method: 'POST' }),
    ).rejects.toBeInstanceOf(UpstreamUnavailableError);
    expect(http.calls).toHaveLength(1);
  });

  it('preserves a timeout error after exhausting retries', async () => {
    const http = new FakeHttpClient().queue(
      new UpstreamTimeoutError('user'),
      new UpstreamTimeoutError('user'),
      new UpstreamTimeoutError('user'),
    );
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
    );

    await expect(
      useCase.execute({ ...baseParams, method: 'GET' }),
    ).rejects.toBeInstanceOf(UpstreamTimeoutError);
    // 1 initial + 2 retries
    expect(http.calls).toHaveLength(3);
  });

  it('fails fast without retrying when the circuit is open', async () => {
    const logger = new FakeLogger();
    const useCase = new ProxyRequestUseCase(
      new FakeHttpClient(),
      new RejectingBreakerRegistry(new CircuitOpenError('user')),
      logger,
      noSleep,
    );

    await expect(
      useCase.execute({ ...baseParams, method: 'GET' }),
    ).rejects.toBeInstanceOf(CircuitOpenError);
    expect(logger.warns.some((w) => w.message.includes('Circuit open'))).toBe(
      true,
    );
  });

  it('wraps an unknown error as UpstreamUnavailable', async () => {
    const useCase = new ProxyRequestUseCase(
      new FakeHttpClient(),
      new RejectingBreakerRegistry(new Error('boom')),
      new FakeLogger(),
      noSleep,
    );

    await expect(
      useCase.execute({ ...baseParams, method: 'POST' }),
    ).rejects.toBeInstanceOf(UpstreamUnavailableError);
  });

  it('treats a configured 5xx status as a retryable failure on GET', async () => {
    const http = new FakeHttpClient().queue(
      response(503, { error: 'unhealthy' }),
      response(200, { ok: true }),
    );
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
      [502, 503, 504],
    );

    const res = await useCase.execute({ ...baseParams, method: 'GET' });
    expect(res.status).toBe(200);
    expect(http.calls).toHaveLength(2);
  });

  it('surfaces a persistent 5xx as an UpstreamServerError with that status', async () => {
    // 3 attempts per idempotent call (retries=2); queue enough for GET + HEAD.
    const http = new FakeHttpClient().queue(...Array(6).fill(response(502)));
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
      [502, 503, 504],
    );

    await expect(
      useCase.execute({ ...baseParams, method: 'GET' }),
    ).rejects.toMatchObject({ status: 502 });
    await expect(
      useCase.execute({ ...baseParams, method: 'HEAD' }),
    ).rejects.toBeInstanceOf(UpstreamServerError);
    expect(http.calls).toHaveLength(6);
  });

  it('does NOT treat a 500 as failure when not in the configured set', async () => {
    const http = new FakeHttpClient().queue(response(500, { error: 'boom' }));
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
      [502, 503, 504],
    );

    const res = await useCase.execute({ ...baseParams, method: 'GET' });
    expect(res.status).toBe(500);
    expect(http.calls).toHaveLength(1);
  });

  it('does NOT retry a 5xx on non-idempotent POST but still fails', async () => {
    const http = new FakeHttpClient().queue(response(503));
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
      noSleep,
      [502, 503, 504],
    );

    await expect(
      useCase.execute({ ...baseParams, method: 'POST' }),
    ).rejects.toBeInstanceOf(UpstreamServerError);
    expect(http.calls).toHaveLength(1);
  });

  it('uses the real default sleep between retries', async () => {
    const http = new FakeHttpClient().queue(
      new UpstreamUnavailableError('user'),
      response(200),
    );
    // No custom sleep -> exercises the default setTimeout path.
    const useCase = new ProxyRequestUseCase(
      http,
      new PassthroughBreakerRegistry(),
      new FakeLogger(),
    );

    const res = await useCase.execute({
      ...baseParams,
      method: 'GET',
      retryBackoffMs: 1,
    });
    expect(res.status).toBe(200);
  });
});
