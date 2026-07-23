import {
  RouteNotFoundError,
  UpstreamUnavailableError,
} from '../../domain/errors/gateway-error';
import { UpstreamResponse } from '../ports/http-client.port';
import { AggregateUserUseCase } from './aggregate-user.use-case';
import { ProxyRequestUseCase } from './proxy-request.use-case';
import { FakeLogger, response } from './__testing__/fakes';

const config = {
  userBaseUrl: 'http://user:3000',
  roleBaseUrl: 'http://role:3000',
  timeoutMs: 1000,
  retries: 1,
  retryBackoffMs: 1,
};

/** Stub proxy whose per-service behaviour is programmable. */
function stubProxy(behaviour: {
  user: () => Promise<UpstreamResponse>;
  role: () => Promise<UpstreamResponse>;
}): ProxyRequestUseCase {
  return {
    execute: (params: { service: string }) =>
      params.service === 'user' ? behaviour.user() : behaviour.role(),
  } as unknown as ProxyRequestUseCase;
}

describe('AggregateUserUseCase', () => {
  it('combines profile and roles when both succeed', async () => {
    const proxy = stubProxy({
      user: () => Promise.resolve(response(200, { id: '1', name: 'Ada' })),
      role: () => Promise.resolve(response(200, [{ role: 'admin' }])),
    });
    const useCase = new AggregateUserUseCase(proxy, config, new FakeLogger());

    const result = await useCase.execute('1', {});

    expect(result.user).toEqual({ id: '1', name: 'Ada' });
    expect(result.roles).toEqual([{ role: 'admin' }]);
    expect(result.degraded).toBe(false);
    expect(result.warnings).toHaveLength(0);
  });

  it('degrades gracefully when role-service is unavailable', async () => {
    const proxy = stubProxy({
      user: () => Promise.resolve(response(200, { id: '1' })),
      role: () => Promise.reject(new UpstreamUnavailableError('role')),
    });
    const useCase = new AggregateUserUseCase(proxy, config, new FakeLogger());

    const result = await useCase.execute('1', {});

    expect(result.user).toEqual({ id: '1' });
    expect(result.roles).toBeNull();
    expect(result.degraded).toBe(true);
    expect(result.warnings[0]).toContain('roles unavailable');
  });

  it('degrades when role-service returns an error status', async () => {
    const proxy = stubProxy({
      user: () => Promise.resolve(response(200, { id: '1' })),
      role: () => Promise.resolve(response(500, { error: 'boom' })),
    });
    const useCase = new AggregateUserUseCase(proxy, config, new FakeLogger());

    const result = await useCase.execute('1', {});
    expect(result.degraded).toBe(true);
    expect(result.warnings[0]).toContain('500');
  });

  it('maps a 404 profile to RouteNotFound', async () => {
    const proxy = stubProxy({
      user: () => Promise.resolve(response(404, { message: 'not found' })),
      role: () => Promise.resolve(response(200, [])),
    });
    const useCase = new AggregateUserUseCase(proxy, config, new FakeLogger());

    await expect(useCase.execute('1', {})).rejects.toBeInstanceOf(
      RouteNotFoundError,
    );
  });

  it('fails when user-service is unreachable (primary resource)', async () => {
    const proxy = stubProxy({
      user: () => Promise.reject(new UpstreamUnavailableError('user')),
      role: () => Promise.resolve(response(200, [])),
    });
    const useCase = new AggregateUserUseCase(proxy, config, new FakeLogger());

    await expect(useCase.execute('1', {})).rejects.toBeInstanceOf(
      UpstreamUnavailableError,
    );
  });

  it('fails when the profile status is an unexpected 5xx', async () => {
    const proxy = stubProxy({
      user: () => Promise.resolve(response(502, {})),
      role: () => Promise.resolve(response(200, [])),
    });
    const useCase = new AggregateUserUseCase(proxy, config, new FakeLogger());

    await expect(useCase.execute('1', {})).rejects.toBeInstanceOf(
      UpstreamUnavailableError,
    );
  });

  it('degrades when the roles payload cannot be parsed', async () => {
    const badRoles: UpstreamResponse = {
      status: 200,
      headers: {},
      body: Buffer.from('not-json{'),
    };
    const proxy = stubProxy({
      user: () => Promise.resolve(response(200, { id: '1' })),
      role: () => Promise.resolve(badRoles),
    });
    const useCase = new AggregateUserUseCase(proxy, config, new FakeLogger());

    const result = await useCase.execute('1', {});
    expect(result.roles).toBeNull();
    expect(result.degraded).toBe(true);
    expect(result.warnings.join(' ')).toContain('could not be parsed');
  });
});
