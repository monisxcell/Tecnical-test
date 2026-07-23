import { Role } from '../../domain/entities/role.entity';
import { RoleName } from '../../domain/value-objects/role-name.vo';

export interface PageQuery {
  offset: number;
  limit: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}

export interface RoleRepository {
  findById(id: string): Promise<Role | null>;
  findByName(name: RoleName): Promise<Role | null>;
  findByIds(ids: string[]): Promise<Role[]>;
  list(query: PageQuery): Promise<Page<Role>>;
  save(role: Role): Promise<void>;
  delete(id: string): Promise<void>;
}
