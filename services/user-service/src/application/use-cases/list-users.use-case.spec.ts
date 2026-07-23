import { User } from '../../domain/entities/user.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import { ListUsersUseCase } from './list-users.use-case';
import { InMemoryUserRepository } from './__testing__/fakes';

function seed(repo: InMemoryUserRepository, count: number): void {
  for (let i = 0; i < count; i += 1) {
    const user = User.register({
      id: `u-${i}`,
      email: Email.create(`user${i}@acme.com`),
      name: UserName.create(`User Number ${i}`),
      now: new Date(2026, 6, 21, 10, 0, i),
    });
    if (i % 2 === 0) {
      user.deactivate(new Date(2026, 6, 22));
    }
    repo.seed(user);
  }
}

describe('ListUsersUseCase', () => {
  let repo: InMemoryUserRepository;
  let useCase: ListUsersUseCase;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    useCase = new ListUsersUseCase(repo);
  });

  it('applies defaults when no pagination is given', async () => {
    seed(repo, 5);
    const result = await useCase.execute({});
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(ListUsersUseCase.DEFAULT_PAGE_SIZE);
    expect(result.total).toBe(5);
    expect(result.items).toHaveLength(5);
  });

  it('masks emails in the collection to prevent harvesting', async () => {
    seed(repo, 3);
    const result = await useCase.execute({});
    for (const item of result.items) {
      expect(item.email).toMatch(/^.\*\*\*@/);
    }
  });

  it('paginates', async () => {
    seed(repo, 25);
    const page2 = await useCase.execute({ page: 2, pageSize: 10 });
    expect(page2.items).toHaveLength(10);
    expect(page2.total).toBe(25);
    expect(page2.page).toBe(2);
  });

  it('filters by active flag', async () => {
    seed(repo, 6); // even ids deactivated -> 3 active, 3 inactive
    const active = await useCase.execute({ active: true });
    expect(active.total).toBe(3);
    expect(active.items.every((u) => u.active)).toBe(true);
  });

  it('clamps invalid page / pageSize to safe bounds', async () => {
    seed(repo, 3);
    const result = await useCase.execute({ page: -5, pageSize: 9999 });
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(ListUsersUseCase.MAX_PAGE_SIZE);
  });

  it('falls back to defaults on non-finite input', async () => {
    const result = await useCase.execute({
      page: Number.NaN,
      pageSize: Number.NaN,
    });
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(ListUsersUseCase.DEFAULT_PAGE_SIZE);
  });
});
