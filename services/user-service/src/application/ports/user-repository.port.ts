import { User } from '../../domain/entities/user.entity';
import { Email } from '../../domain/value-objects/email.vo';

export interface PageQuery {
  offset: number;
  limit: number;
  /** When defined, filters by active flag; when undefined, returns all. */
  active?: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: Email): Promise<User | null>;
  list(query: PageQuery): Promise<Page<User>>;
  save(user: User): Promise<void>;
}
