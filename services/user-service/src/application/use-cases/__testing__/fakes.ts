import { User } from '../../../domain/entities/user.entity';
import { DomainEvent } from '../../../domain/events/domain-event';
import { Email } from '../../../domain/value-objects/email.vo';
import { UserProfileView } from '../../dto/user-profile.view';
import { EventPublisher } from '../../ports/event-publisher.port';
import { LoggerPort } from '../../ports/logger.port';
import { Clock, IdGenerator } from '../../ports/support.port';
import { UserCache } from '../../ports/user-cache.port';
import {
  Page,
  PageQuery,
  UserRepository,
} from '../../ports/user-repository.port';

export class InMemoryUserRepository implements UserRepository {
  private readonly byId = new Map<string, User>();

  seed(user: User): void {
    this.byId.set(user.id, user);
  }

  async findById(id: string): Promise<User | null> {
    return this.byId.get(id) ?? null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    for (const user of this.byId.values()) {
      if (user.email.equals(email)) return user;
    }
    return null;
  }

  async list(query: PageQuery): Promise<Page<User>> {
    let all = Array.from(this.byId.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
    if (query.active !== undefined) {
      all = all.filter((u) => u.active === query.active);
    }
    const items = all.slice(query.offset, query.offset + query.limit);
    return {
      items,
      total: all.length,
      offset: query.offset,
      limit: query.limit,
    };
  }

  async save(user: User): Promise<void> {
    this.byId.set(user.id, user);
  }

  get size(): number {
    return this.byId.size;
  }
}

export class InMemoryUserCache implements UserCache {
  public readonly store = new Map<string, UserProfileView>();
  public failReads = false;
  public failWrites = false;
  public getCalls = 0;
  public setCalls = 0;
  public invalidateCalls: string[] = [];

  async get(id: string): Promise<UserProfileView | null> {
    this.getCalls += 1;
    if (this.failReads) throw new Error('cache read down');
    return this.store.get(id) ?? null;
  }

  async set(view: UserProfileView): Promise<void> {
    this.setCalls += 1;
    if (this.failWrites) throw new Error('cache write down');
    this.store.set(view.id, view);
  }

  async invalidate(id: string): Promise<void> {
    this.invalidateCalls.push(id);
    this.store.delete(id);
  }
}

export class RecordingEventPublisher implements EventPublisher {
  public readonly published: Array<{
    routingKey: string;
    event: DomainEvent<unknown>;
  }> = [];
  public shouldThrow = false;

  async publish(routingKey: string, event: DomainEvent<unknown>): Promise<void> {
    if (this.shouldThrow) {
      throw new Error('broker down');
    }
    this.published.push({ routingKey, event });
  }

  keys(): string[] {
    return this.published.map((p) => p.routingKey);
  }

  last(): DomainEvent<unknown> | undefined {
    return this.published[this.published.length - 1]?.event;
  }
}

export class FakeLogger implements LoggerPort {
  public readonly warns: Array<{ message: string; context?: object }> = [];
  public readonly errors: Array<{ message: string; context?: object }> = [];
  warn(message: string, context?: Record<string, unknown>): void {
    this.warns.push({ message, context });
  }
  error(message: string, context?: Record<string, unknown>): void {
    this.errors.push({ message, context });
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private n = 0;
  uuid(): string {
    return `id-${++this.n}`;
  }
}

export class FixedClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return this.current;
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}
