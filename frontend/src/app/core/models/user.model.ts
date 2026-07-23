import { Role } from './role.model';

/** Profile view shape returned by user-service. */
export interface UserProfile {
  id: string;
  email: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Paginated collection envelope (user-service ListUsers). */
export interface PagedUsers {
  items: UserProfile[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ListUsersQuery {
  page?: number;
  pageSize?: number;
  active?: boolean;
}

export interface CreateUserRequest {
  email: string;
  name: string;
}

export interface UpdateUserRequest {
  name?: string;
  active?: boolean;
}

/** Aggregated BFF view: GET /api/bff/users/:id. */
export interface AggregatedUser {
  user: UserProfile;
  roles: Role[] | null;
  degraded: boolean;
  warnings: string[];
}
