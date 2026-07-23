/** Role view shape returned by role-service. */
export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

/** Paginated roles envelope (role-service ListRoles). */
export interface PagedRoles {
  items: Role[];
  total: number;
  page: number;
  pageSize: number;
}

/** GET /api/users/:userId/roles response. */
export interface UserRoles {
  userId: string;
  roles: Role[];
}
