import { Role } from '../../domain/entities/role.entity';
import { RoleNotFoundError } from '../../domain/errors/domain-error';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { GetRoleUseCase } from './get-role.use-case';
import { InMemoryRoleRepository } from './__testing__/fakes';

describe('GetRoleUseCase', () => {
  let repo: InMemoryRoleRepository;
  let useCase: GetRoleUseCase;

  beforeEach(() => {
    repo = new InMemoryRoleRepository();
    useCase = new GetRoleUseCase(repo);
  });

  it('returns a role view when it exists', async () => {
    repo.seed(
      Role.create({
        id: 'r-1',
        name: RoleName.create('editor'),
        description: RoleDescription.create('Editors'),
        permissions: [Permission.create('user:read')],
        now: new Date('2026-07-21T10:00:00Z'),
      }),
    );
    const view = await useCase.execute('r-1');
    expect(view.name).toBe('editor');
    expect(view.permissions).toEqual(['user:read']);
  });

  it('throws when the role is missing', async () => {
    await expect(useCase.execute('missing')).rejects.toBeInstanceOf(
      RoleNotFoundError,
    );
  });
});
