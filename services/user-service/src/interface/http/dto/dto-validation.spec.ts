import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateUserRequestDto } from './create-user-request.dto';
import { ListUsersQueryDto } from './list-users-query.dto';
import { UpdateUserRequestDto } from './update-user-request.dto';

function errorsFor<T extends object>(cls: new () => T, payload: object): string[] {
  const dto = plainToInstance(cls, payload);
  return validateSync(dto).flatMap((e) => Object.keys(e.constraints ?? {}));
}

describe('CreateUserRequestDto', () => {
  it('accepts a valid payload', () => {
    expect(
      errorsFor(CreateUserRequestDto, { email: 'a@b.com', name: 'Ada L' }),
    ).toHaveLength(0);
  });

  it('rejects an invalid email and short name', () => {
    const errors = errorsFor(CreateUserRequestDto, { email: 'nope', name: 'a' });
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a non-uuid id', () => {
    const errors = errorsFor(CreateUserRequestDto, {
      id: 'not-a-uuid',
      email: 'a@b.com',
      name: 'Ada L',
    });
    expect(errors).toContain('isUuid');
  });
});

describe('UpdateUserRequestDto', () => {
  it('accepts a partial payload', () => {
    expect(errorsFor(UpdateUserRequestDto, { active: false })).toHaveLength(0);
    expect(errorsFor(UpdateUserRequestDto, {})).toHaveLength(0);
  });

  it('rejects a non-boolean active flag', () => {
    const errors = errorsFor(UpdateUserRequestDto, { active: 'yes' });
    expect(errors).toContain('isBoolean');
  });
});

describe('ListUsersQueryDto', () => {
  it('coerces and accepts numeric query params', () => {
    const dto = plainToInstance(ListUsersQueryDto, {
      page: '2',
      pageSize: '10',
    });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.page).toBe(2);
  });

  it('rejects a pageSize above the maximum', () => {
    const errors = errorsFor(ListUsersQueryDto, { pageSize: '9999' });
    expect(errors).toContain('max');
  });
});
