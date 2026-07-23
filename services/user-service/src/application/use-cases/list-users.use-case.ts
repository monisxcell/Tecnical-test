import { User } from '../../domain/entities/user.entity';
import {
  toUserProfileView,
  UserProfileView,
} from '../dto/user-profile.view';
import { Page, UserRepository } from '../ports/user-repository.port';

export interface ListUsersQuery {
  page?: number;
  pageSize?: number;
  active?: boolean;
}

export interface PagedUsers {
  items: UserProfileView[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Lists user profiles with defensive pagination bounds. Query-side read: not
 * cached at the collection level (only individual profiles are cached), so it
 * always reflects the current database state.
 */
export class ListUsersUseCase {
  static readonly DEFAULT_PAGE_SIZE = 20;
  static readonly MAX_PAGE_SIZE = 100;

  constructor(private readonly users: UserRepository) {}

  async execute(query: ListUsersQuery): Promise<PagedUsers> {
    const page = this.normalizePage(query.page);
    const pageSize = this.normalizePageSize(query.pageSize);

    const result: Page<User> = await this.users.list({
      offset: (page - 1) * pageSize,
      limit: pageSize,
      active: query.active,
    });

    return {
      // Mask emails in the collection to avoid address harvesting; the detail
      // endpoint returns the full address to an admin/owner.
      items: result.items.map((user) =>
        toUserProfileView(user, { maskEmail: true }),
      ),
      total: result.total,
      page,
      pageSize,
    };
  }

  private normalizePage(raw?: number): number {
    if (!raw || !Number.isFinite(raw) || raw < 1) {
      return 1;
    }
    return Math.floor(raw);
  }

  private normalizePageSize(raw?: number): number {
    if (!raw || !Number.isFinite(raw) || raw < 1) {
      return ListUsersUseCase.DEFAULT_PAGE_SIZE;
    }
    return Math.min(Math.floor(raw), ListUsersUseCase.MAX_PAGE_SIZE);
  }
}
