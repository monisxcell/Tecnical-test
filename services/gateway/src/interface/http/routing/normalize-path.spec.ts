import { normalizePath } from './normalize-path';

describe('normalizePath', () => {
  it('drops the query string and fragment', () => {
    expect(normalizePath('/api/users?page=1')).toBe('/api/users');
    expect(normalizePath('/api/users#frag')).toBe('/api/users');
  });

  it('percent-decodes a single layer', () => {
    expect(normalizePath('/api/users/%61%62')).toBe('/api/users/ab');
  });

  it('collapses duplicate slashes', () => {
    expect(normalizePath('/api//users///1')).toBe('/api/users/1');
  });

  it('removes a trailing slash (but keeps root)', () => {
    expect(normalizePath('/api/users/')).toBe('/api/users');
    expect(normalizePath('/')).toBe('/');
  });

  it('keeps the raw form on malformed percent-encoding', () => {
    expect(normalizePath('/api/%ZZ')).toBe('/api/%ZZ');
  });

  it('produces the same value the guard and router both consume', () => {
    const encoded = '/api//auth/login?x=1';
    expect(normalizePath(encoded)).toBe('/api/auth/login');
  });
});
