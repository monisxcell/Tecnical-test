import { Role } from '../../domain/entities/role.entity';
import { RoleView, toRoleView } from '../dto/role.view';
import { Page, RoleRepository } from '../ports/role-repository.port';

export interface ListRolesQuery {
  page?: number;
  pageSize?: number;
}

export interface PagedRoles {
  items: RoleView[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Lists roles with defensive pagination bounds. Query-side read reflecting the
 * current database state.
 */
export class ListRolesUseCase {
  static readonly DEFAULT_PAGE_SIZE = 20;
  static readonly MAX_PAGE_SIZE = 100;

  constructor(private readonly roles: RoleRepository) {}

  async execute(query: ListRolesQuery): Promise<PagedRoles> {
    const page = this.normalizePage(query.page);
    const pageSize = this.normalizePageSize(query.pageSize);

    const result: Page<Role> = await this.roles.list({
      offset: (page - 1) * pageSize,
      limit: pageSize,
    });

    return {
      items: result.items.map(toRoleView),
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
      return ListRolesUseCase.DEFAULT_PAGE_SIZE;
    }
    return Math.min(Math.floor(raw), ListRolesUseCase.MAX_PAGE_SIZE);
  }
}
