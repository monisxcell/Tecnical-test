import { UserNotFoundError } from '../../domain/errors/domain-error';
import {
  toUserProfileView,
  UserProfileView,
} from '../dto/user-profile.view';
import { LoggerPort } from '../ports/logger.port';
import { UserCache } from '../ports/user-cache.port';
import { UserRepository } from '../ports/user-repository.port';

/**
 * Reads a user profile by id using a cache-aside strategy (architecture doc
 * 5.5): the cache is consulted first; on a miss the source of truth is read and
 * the cache is populated. Cache failures degrade gracefully to the database.
 */
export class GetUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly cache: UserCache,
    private readonly logger: LoggerPort,
  ) {}

  async execute(id: string): Promise<UserProfileView> {
    const cached = await this.readCache(id);
    if (cached) {
      return cached;
    }

    const user = await this.users.findById(id);
    if (!user) {
      throw new UserNotFoundError(id);
    }

    const view = toUserProfileView(user);
    await this.writeCache(view);
    return view;
  }

  private async readCache(id: string): Promise<UserProfileView | null> {
    try {
      return await this.cache.get(id);
    } catch (err) {
      this.logger.warn('User cache read failed; falling back to database', {
        userId: id,
        error: (err as Error).message,
      });
      return null;
    }
  }

  private async writeCache(view: UserProfileView): Promise<void> {
    try {
      await this.cache.set(view);
    } catch (err) {
      this.logger.warn('User cache write failed', {
        userId: view.id,
        error: (err as Error).message,
      });
    }
  }
}
