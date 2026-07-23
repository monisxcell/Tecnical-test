import { ServiceUrls } from '../../../infrastructure/config/configuration';
import { resolveRoute } from './route-resolver';

const services: ServiceUrls = {
  auth: 'http://auth:3000',
  user: 'http://user:3000',
  role: 'http://role:3000',
  audit: 'http://audit:3000',
  ai: 'http://ai:3000',
};

describe('resolveRoute', () => {
  it.each([
    ['/api/auth/login', 'auth'],
    ['/api/users', 'user'],
    ['/api/users/123', 'user'],
    ['/api/roles', 'role'],
    ['/api/roles/9', 'role'],
    ['/api/audit', 'audit'],
    ['/api/audit/evt-1', 'audit'],
    ['/api/ai/query', 'ai'],
  ])('routes %s to %s', (path, expected) => {
    expect(resolveRoute(path, services)?.service).toBe(expected);
  });

  it('routes user-roles subpath to role-service (specific wins over generic)', () => {
    const route = resolveRoute('/api/users/123/roles', services);
    expect(route?.service).toBe('role');
    expect(route?.baseUrl).toBe('http://role:3000');
  });

  it('routes a single role assignment to role-service', () => {
    expect(resolveRoute('/api/users/123/roles/456', services)?.service).toBe(
      'role',
    );
  });

  it('ignores the query string', () => {
    expect(resolveRoute('/api/users?page=1', services)?.service).toBe('user');
  });

  it('returns null for unmapped paths (e.g. bff, unknown)', () => {
    expect(resolveRoute('/api/bff/users/1', services)).toBeNull();
    expect(resolveRoute('/api/unknown', services)).toBeNull();
    expect(resolveRoute('/health', services)).toBeNull();
  });
});
