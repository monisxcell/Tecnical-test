import { Permission } from '../value-objects/permission.vo';
import { RoleDescription } from '../value-objects/role-description.vo';
import { RoleName } from '../value-objects/role-name.vo';
import { Role } from './role.entity';

const NOW = new Date('2026-07-21T10:00:00Z');

function role(permissions: string[] = ['user:read']): Role {
  return Role.create({
    id: 'r-1',
    name: RoleName.create('editor'),
    description: RoleDescription.create('Editors'),
    permissions: permissions.map((p) => Permission.create(p)),
    now: NOW,
  });
}

describe('Role', () => {
  it('creates a role and de-duplicates permissions', () => {
    const r = role(['user:read', 'user:read', 'user:write']);
    expect(r.permissions.map((p) => p.toString())).toEqual([
      'user:read',
      'user:write',
    ]);
    expect(r.createdAt).toEqual(NOW);
    expect(r.updatedAt).toEqual(NOW);
  });

  it('reports whether it has a permission', () => {
    const r = role(['user:read']);
    expect(r.hasPermission(Permission.create('user:read'))).toBe(true);
    expect(r.hasPermission(Permission.create('user:write'))).toBe(false);
  });

  it('returns a copy of the permission list (no external mutation)', () => {
    const r = role(['user:read']);
    r.permissions.push(Permission.create('user:write'));
    expect(r.permissions).toHaveLength(1);
  });

  it('updates the description and bumps updatedAt', () => {
    const r = role();
    const later = new Date(NOW.getTime() + 1000);
    const changed = r.update(
      { description: RoleDescription.create('New') },
      later,
    );
    expect(changed).toEqual(['description']);
    expect(r.description.toString()).toBe('New');
    expect(r.updatedAt).toEqual(later);
  });

  it('replaces the permission set when it differs', () => {
    const r = role(['user:read']);
    const changed = r.update(
      { permissions: [Permission.create('role:read')] },
      NOW,
    );
    expect(changed).toEqual(['permissions']);
    expect(r.permissions.map((p) => p.toString())).toEqual(['role:read']);
  });

  it('treats a permission set with the same members (any order) as unchanged', () => {
    const r = role(['user:read', 'user:write']);
    const changed = r.update(
      {
        permissions: [
          Permission.create('user:write'),
          Permission.create('user:read'),
        ],
      },
      NOW,
    );
    expect(changed).toEqual([]);
  });

  it('reports no change for an identical description', () => {
    const r = role();
    const changed = r.update(
      { description: RoleDescription.create('Editors') },
      NOW,
    );
    expect(changed).toEqual([]);
  });

  it('reports multiple changed fields together', () => {
    const r = role(['user:read']);
    const changed = r.update(
      {
        description: RoleDescription.create('Changed'),
        permissions: [Permission.create('audit:read')],
      },
      NOW,
    );
    expect(changed.sort()).toEqual(['description', 'permissions']);
  });

  it('rehydrates from persisted props', () => {
    const r = Role.rehydrate({
      id: 'r-9',
      name: RoleName.create('viewer'),
      description: RoleDescription.create(''),
      permissions: [Permission.create('user:read')],
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(r.id).toBe('r-9');
    expect(r.name.toString()).toBe('viewer');
  });
});
