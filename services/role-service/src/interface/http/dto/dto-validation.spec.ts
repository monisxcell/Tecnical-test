import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateRoleRequestDto } from './create-role-request.dto';
import { ListRolesQueryDto } from './list-roles-query.dto';
import { UpdateRoleRequestDto } from './update-role-request.dto';

function errorsFor<T extends object>(cls: new () => T, payload: object): string[] {
  const dto = plainToInstance(cls, payload);
  return validateSync(dto).flatMap((e) => Object.keys(e.constraints ?? {}));
}

describe('DTO validation', () => {
  it('accepts a valid create payload', () => {
    expect(
      errorsFor(CreateRoleRequestDto, {
        name: 'editor',
        description: 'Editors',
        permissions: ['user:read'],
      }),
    ).toHaveLength(0);
  });

  it('rejects a create payload with a short name', () => {
    expect(
      errorsFor(CreateRoleRequestDto, { name: 'x' }).length,
    ).toBeGreaterThan(0);
  });

  it('rejects too many permissions', () => {
    const permissions = Array.from({ length: 51 }, (_, i) => `p${i}`);
    expect(
      errorsFor(CreateRoleRequestDto, { name: 'editor', permissions }).length,
    ).toBeGreaterThan(0);
  });

  it('accepts an empty update payload (all fields optional)', () => {
    expect(errorsFor(UpdateRoleRequestDto, {})).toHaveLength(0);
  });

  it('rejects an over-long description on update', () => {
    expect(
      errorsFor(UpdateRoleRequestDto, { description: 'x'.repeat(501) }).length,
    ).toBeGreaterThan(0);
  });

  it('coerces and bounds list query params', () => {
    const dto = plainToInstance(ListRolesQueryDto, { page: '2', pageSize: '10' });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.page).toBe(2);
    expect(dto.pageSize).toBe(10);
  });

  it('rejects a page size above the max', () => {
    expect(
      errorsFor(ListRolesQueryDto, { pageSize: 9999 }).length,
    ).toBeGreaterThan(0);
  });
});
