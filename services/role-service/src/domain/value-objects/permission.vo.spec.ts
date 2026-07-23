import { InvalidPermissionError } from '../errors/domain-error';
import { Permission, PermissionCatalog } from './permission.vo';

describe('Permission', () => {
  it('creates a permission present in the catalog', () => {
    const p = Permission.create('role:assign');
    expect(p.toString()).toBe(PermissionCatalog.RoleAssign);
  });

  it('normalizes case and surrounding whitespace', () => {
    expect(Permission.create('  ROLE:Read ').toString()).toBe('role:read');
  });

  it('rejects an unknown permission', () => {
    expect(() => Permission.create('role:god')).toThrow(InvalidPermissionError);
  });

  it('rejects a non-string value', () => {
    expect(() => Permission.create(42 as unknown as string)).toThrow(
      InvalidPermissionError,
    );
  });

  it('exposes the whole catalog via all()', () => {
    const all = Permission.all().map((p) => p.toString());
    expect(all).toEqual(Object.values(PermissionCatalog));
  });

  it('compares by value', () => {
    expect(Permission.create('user:read').equals(Permission.create('user:read'))).toBe(
      true,
    );
    expect(
      Permission.create('user:read').equals(Permission.create('user:write')),
    ).toBe(false);
    expect(Permission.create('user:read').equals({} as Permission)).toBe(false);
  });
});
