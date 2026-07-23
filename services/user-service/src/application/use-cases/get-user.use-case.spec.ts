import { User } from '../../domain/entities/user.entity';
import { UserNotFoundError } from '../../domain/errors/domain-error';
import { Email } from '../../domain/value-objects/email.vo';
import { UserName } from '../../domain/value-objects/user-name.vo';
import { GetUserUseCase } from './get-user.use-case';
import {
  FakeLogger,
  InMemoryUserCache,
  InMemoryUserRepository,
} from './__testing__/fakes';

function seedUser(repo: InMemoryUserRepository, id = 'u-1'): User {
  const user = User.register({
    id,
    email: Email.create('a@b.com'),
    name: UserName.create('Ada L'),
    now: new Date('2026-07-21T10:00:00Z'),
  });
  repo.seed(user);
  return user;
}

describe('GetUserUseCase', () => {
  let repo: InMemoryUserRepository;
  let cache: InMemoryUserCache;
  let logger: FakeLogger;
  let useCase: GetUserUseCase;

  beforeEach(() => {
    repo = new InMemoryUserRepository();
    cache = new InMemoryUserCache();
    logger = new FakeLogger();
    useCase = new GetUserUseCase(repo, cache, logger);
  });

  it('serves from the database on a cache miss and populates the cache', async () => {
    seedUser(repo);
    const view = await useCase.execute('u-1');
    expect(view.id).toBe('u-1');
    expect(cache.store.get('u-1')).toEqual(view);
    expect(cache.setCalls).toBe(1);
  });

  it('serves from the cache on a hit without touching the database', async () => {
    seedUser(repo);
    await useCase.execute('u-1'); // populate
    const spy = jest.spyOn(repo, 'findById');
    const view = await useCase.execute('u-1');
    expect(view.id).toBe('u-1');
    expect(spy).not.toHaveBeenCalled();
  });

  it('throws when the user does not exist', async () => {
    await expect(useCase.execute('missing')).rejects.toBeInstanceOf(
      UserNotFoundError,
    );
  });

  it('degrades to the database when the cache read fails', async () => {
    seedUser(repo);
    cache.failReads = true;
    const view = await useCase.execute('u-1');
    expect(view.id).toBe('u-1');
    expect(logger.warns.length).toBeGreaterThanOrEqual(1);
  });

  it('does not fail when the cache write fails', async () => {
    seedUser(repo);
    cache.failWrites = true;
    const view = await useCase.execute('u-1');
    expect(view.id).toBe('u-1');
    expect(logger.warns.length).toBeGreaterThanOrEqual(1);
  });
});
