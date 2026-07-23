import { InvalidRoleNameError } from '../errors/domain-error';
import { RoleName } from './role-name.vo';

describe('RoleName', () => {
  it('normalizes to trimmed lowercase', () => {
    expect(RoleName.create('  Admin ').toString()).toBe('admin');
  });

  it('accepts letters, digits, hyphen and underscore', () => {
    expect(RoleName.create('team_lead-2').toString()).toBe('team_lead-2');
  });

  it('rejects a too-short name', () => {
    expect(() => RoleName.create('a')).toThrow(InvalidRoleNameError);
  });

  it('rejects a too-long name', () => {
    expect(() => RoleName.create('a'.repeat(65))).toThrow(InvalidRoleNameError);
  });

  it('rejects illegal characters', () => {
    expect(() => RoleName.create('admin!')).toThrow(InvalidRoleNameError);
    expect(() => RoleName.create('has space')).toThrow(InvalidRoleNameError);
    expect(() => RoleName.create('-leading')).toThrow(InvalidRoleNameError);
  });

  it('rejects a non-string', () => {
    expect(() => RoleName.create(null as unknown as string)).toThrow(
      InvalidRoleNameError,
    );
  });

  it('compares by value', () => {
    expect(RoleName.create('editor').equals(RoleName.create('EDITOR'))).toBe(
      true,
    );
    expect(RoleName.create('editor').equals(RoleName.create('viewer'))).toBe(
      false,
    );
    expect(RoleName.create('editor').equals({} as RoleName)).toBe(false);
  });
});
