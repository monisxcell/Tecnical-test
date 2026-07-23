import { InvalidRoleDescriptionError } from '../errors/domain-error';
import { RoleDescription } from './role-description.vo';

describe('RoleDescription', () => {
  it('treats undefined/null as an empty description', () => {
    expect(RoleDescription.create().isEmpty()).toBe(true);
    expect(RoleDescription.create(null).toString()).toBe('');
  });

  it('trims surrounding whitespace', () => {
    expect(RoleDescription.create('  hello  ').toString()).toBe('hello');
  });

  it('rejects a too-long description', () => {
    expect(() => RoleDescription.create('x'.repeat(501))).toThrow(
      InvalidRoleDescriptionError,
    );
  });

  it('rejects control characters', () => {
    const withControl = `bad${String.fromCharCode(7)}value`;
    expect(() => RoleDescription.create(withControl)).toThrow(
      InvalidRoleDescriptionError,
    );
  });

  it('rejects a non-string', () => {
    expect(() => RoleDescription.create(5 as unknown as string)).toThrow(
      InvalidRoleDescriptionError,
    );
  });

  it('compares by value', () => {
    expect(RoleDescription.create('a').equals(RoleDescription.create('a'))).toBe(
      true,
    );
    expect(RoleDescription.create('a').equals(RoleDescription.create('b'))).toBe(
      false,
    );
    expect(RoleDescription.create('a').equals({} as RoleDescription)).toBe(
      false,
    );
  });
});
