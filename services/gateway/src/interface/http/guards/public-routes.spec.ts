import { isPublicRoute } from './public-routes';

describe('isPublicRoute', () => {
  it('allows the auth entry points without a token', () => {
    expect(isPublicRoute('POST', '/api/auth/login')).toBe(true);
    expect(isPublicRoute('POST', '/api/auth/register')).toBe(true);
    expect(isPublicRoute('POST', '/api/auth/refresh')).toBe(true);
    expect(isPublicRoute('GET', '/api/auth/.well-known/jwks.json')).toBe(true);
  });

  it('allows health and CORS preflight', () => {
    expect(isPublicRoute('GET', '/health')).toBe(true);
    expect(isPublicRoute('OPTIONS', '/api/users')).toBe(true);
  });

  it('protects everything else', () => {
    expect(isPublicRoute('POST', '/api/auth/logout')).toBe(false);
    expect(isPublicRoute('GET', '/api/users')).toBe(false);
    expect(isPublicRoute('GET', '/api/auth/login')).toBe(false); // wrong method
  });

  it('ignores the query string', () => {
    expect(isPublicRoute('POST', '/api/auth/login?x=1')).toBe(true);
  });
});
