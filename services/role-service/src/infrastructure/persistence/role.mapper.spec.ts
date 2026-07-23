import { Role } from '../../domain/entities/role.entity';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { RoleMapper } from './role.mapper';
import { RoleOrmEntity } from './role.orm-entity';

const NOW = new Date('2026-07-21T10:00:00Z');

describe('RoleMapper', () => {
  it('maps a domain role to an ORM row', () => {
    const role = Role.create({
      id: 'r-1',
      name: RoleName.create('editor'),
      description: RoleDescription.create('Editors'),
      permissions: [Permission.create('user:read')],
      now: NOW,
    });
    const row = RoleMapper.toOrm(role);
    expect(row.id).toBe('r-1');
    expect(row.name).toBe('editor');
    expect(row.description).toBe('Editors');
    expect(row.permissions).toEqual(['user:read']);
  });

  it('maps an ORM row back to a domain role', () => {
    const row = new RoleOrmEntity();
    row.id = 'r-2';
    row.name = 'viewer';
    row.description = '';
    row.permissions = ['user:read', 'role:read'];
    row.createdAt = NOW;
    row.updatedAt = NOW;

    const role = RoleMapper.toDomain(row);
    expect(role.id).toBe('r-2');
    expect(role.name.toString()).toBe('viewer');
    expect(role.permissions.map((p) => p.toString())).toEqual([
      'user:read',
      'role:read',
    ]);
  });

  it('tolerates a null/empty permissions column', () => {
    const row = new RoleOrmEntity();
    row.id = 'r-3';
    row.name = 'empty';
    row.description = '';
    row.permissions = undefined as unknown as string[];
    row.createdAt = NOW;
    row.updatedAt = NOW;

    const role = RoleMapper.toDomain(row);
    expect(role.permissions).toEqual([]);
  });
});
