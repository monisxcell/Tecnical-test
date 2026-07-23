import { AppConfig } from '../config/configuration';
import { FetchLike, HttpRolesProvider } from './http-roles-provider';

const config = {
  roleService: {
    url: 'http://role-service:3000',
    internalApiKey: 'shared-secret',
    timeoutMs: 2000,
  },
} as AppConfig;

function ok(body: unknown): ReturnType<FetchLike> {
  return Promise.resolve({
    ok: true,
    status: 200,
    json: async () => body,
  });
}

describe('HttpRolesProvider', () => {
  it('calls the internal endpoint with the shared api key and returns role names', async () => {
    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    const fetchImpl: FetchLike = (url, init) => {
      calls.push({ url, headers: init.headers });
      return ok({ userId: 'user-1', roles: ['admin', 'editor'] });
    };
    const provider = new HttpRolesProvider(config, fetchImpl);

    const roles = await provider.getRolesForUser('user-1');

    expect(roles).toEqual(['admin', 'editor']);
    expect(calls[0].url).toBe(
      'http://role-service:3000/internal/users/user-1/roles',
    );
    expect(calls[0].headers['x-internal-api-key']).toBe('shared-secret');
  });

  it('url-encodes the user id', async () => {
    let seen = '';
    const fetchImpl: FetchLike = (url) => {
      seen = url;
      return ok({ userId: 'a/b', roles: [] });
    };
    await new HttpRolesProvider(config, fetchImpl).getRolesForUser('a/b');
    expect(seen).toContain('/internal/users/a%2Fb/roles');
  });

  it('throws on a non-2xx response', async () => {
    const fetchImpl: FetchLike = () =>
      Promise.resolve({ ok: false, status: 503, json: async () => ({}) });
    await expect(
      new HttpRolesProvider(config, fetchImpl).getRolesForUser('user-1'),
    ).rejects.toThrow('503');
  });

  it('throws when the response body is malformed', async () => {
    const fetchImpl: FetchLike = () => ok({ userId: 'user-1' });
    await expect(
      new HttpRolesProvider(config, fetchImpl).getRolesForUser('user-1'),
    ).rejects.toThrow('malformed');
  });

  it('filters out non-string entries defensively', async () => {
    const fetchImpl: FetchLike = () =>
      ok({ userId: 'user-1', roles: ['admin', 42, null, 'editor'] });
    const roles = await new HttpRolesProvider(config, fetchImpl).getRolesForUser(
      'user-1',
    );
    expect(roles).toEqual(['admin', 'editor']);
  });

  it('propagates a transport error (aborted/timeout)', async () => {
    const fetchImpl: FetchLike = () => Promise.reject(new Error('aborted'));
    await expect(
      new HttpRolesProvider(config, fetchImpl).getRolesForUser('user-1'),
    ).rejects.toThrow('aborted');
  });
});
