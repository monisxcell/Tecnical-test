import { Role } from '../../domain/entities/role.entity';
import { Permission } from '../../domain/value-objects/permission.vo';
import { RoleDescription } from '../../domain/value-objects/role-description.vo';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import { ListRolesUseCase } from './list-roles.use-case';
import { InMemoryRoleRepository } from './__testing__/fakes';

function seed(repo: InMemoryRoleRepository, n: number): void {
  for (let i = 0; i < n; i += 1) {
    repo.seed(
      Role.create({
        id: `r-${i}`,
        name: RoleName.create(`role-${i}`),
        description: RoleDescription.create(''),
        permissions: [Permission.create('user:read')],
        now: new Date(2026, 0, 1, 0, 0, i),
      }),
    );
  }
}

describe('ListRolesUseCase', () => {
  let repo: InMemoryRoleRepository;
  let useCase: ListRolesUseCase;

  beforeEach(() => {
    repo = new InMemoryRoleRepository();
    useCase = new ListRolesUseCase(repo);
  });

  it('applies defaults when no pagination is provided', async () => {
    seed(repo, 3);
    const result = await useCase.execute({});
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(ListRolesUseCase.DEFAULT_PAGE_SIZE);
    expect(result.total).toBe(3);
    expect(result.items).toHaveLength(3);
  });

  it('paginates', async () => {
    seed(repo, 25);
    const result = await useCase.execute({ page: 2, pageSize: 10 });
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(10);
    expect(result.items).toHaveLength(10);
    expect(result.total).toBe(25);
  });

  it('clamps invalid values to safe bounds', async () => {
    seed(repo, 5);
    const result = await useCase.execute({ page: -1, pageSize: 9999 });
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(ListRolesUseCase.MAX_PAGE_SIZE);
  });
});
