import { Credential } from '../../../domain/entities/credential.entity';
import { InvalidTokenError } from '../../../domain/errors/domain-error';
import { Email } from '../../../domain/value-objects/email.vo';
import { DomainEvent } from '../../../domain/events/domain-event';
import { CredentialRepository } from '../../ports/credential-repository.port';
import { EventPublisher } from '../../ports/event-publisher.port';
import { LoggerPort } from '../../ports/logger.port';
import { PasswordHasher } from '../../ports/password-hasher.port';
import { RefreshTokenStore } from '../../ports/refresh-token-store.port';
import { RolesProvider } from '../../ports/roles-provider.port';
import { TokenDenylist } from '../../ports/token-denylist.port';
import {
  SignedToken,
  SignTokenInput,
  TokenSigner,
  TokenType,
  VerifiedToken,
} from '../../ports/token-signer.port';
import { Clock, IdGenerator } from '../../ports/support.port';

export class InMemoryCredentialRepository implements CredentialRepository {
  private readonly byId = new Map<string, Credential>();

  async findByEmail(email: Email): Promise<Credential | null> {
    for (const cred of this.byId.values()) {
      if (cred.email.equals(email)) return cred;
    }
    return null;
  }

  async findById(id: string): Promise<Credential | null> {
    return this.byId.get(id) ?? null;
  }

  async save(credential: Credential): Promise<void> {
    this.byId.set(credential.id, credential);
  }

  get size(): number {
    return this.byId.size;
  }
}

/** Deterministic hasher: hash = `hashed:<plain>`. */
export class FakePasswordHasher implements PasswordHasher {
  public dummyVerifyCalls = 0;
  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }
  async verify(hash: string, plain: string): Promise<boolean> {
    return hash === `hashed:${plain}`;
  }
  async dummyVerify(_plain: string): Promise<void> {
    void _plain;
    this.dummyVerifyCalls += 1;
  }
}

/** Opaque, decodable token signer for tests: token encodes its claims. */
export class FakeTokenSigner implements TokenSigner {
  public failVerify = false;
  private counter = 0;

  constructor(private readonly now: () => Date = () => new Date()) {}

  algorithm(): string {
    return 'HS256';
  }

  sign(input: SignTokenInput): SignedToken {
    const jti = `jti-${++this.counter}`;
    const expiresAt = new Date(this.now().getTime() + input.ttlSeconds * 1000);
    const claims: VerifiedToken = {
      subject: input.subject,
      email: input.email,
      roles: input.roles,
      type: input.type,
      jti,
      expiresAt,
    };
    return {
      token: Buffer.from(JSON.stringify(claims)).toString('base64'),
      jti,
      expiresIn: input.ttlSeconds,
      expiresAt,
    };
  }

  verify(token: string, expected?: TokenType): VerifiedToken {
    if (this.failVerify) {
      throw new InvalidTokenError('invalid token');
    }
    const claims = JSON.parse(
      Buffer.from(token, 'base64').toString('utf8'),
    ) as VerifiedToken;
    claims.expiresAt = new Date(claims.expiresAt);
    if (expected && claims.type !== expected) {
      throw new InvalidTokenError(`expected ${expected} token`);
    }
    return claims;
  }
}

export class InMemoryDenylist implements TokenDenylist {
  public readonly revoked = new Map<string, number>();
  async revoke(jti: string, ttlSeconds: number): Promise<void> {
    this.revoked.set(jti, ttlSeconds);
  }
  async isRevoked(jti: string): Promise<boolean> {
    return this.revoked.has(jti);
  }
}

export class InMemoryRefreshStore implements RefreshTokenStore {
  public readonly items = new Map<string, string>();
  public revokeAllCalls: string[] = [];

  async save(jti: string, userId: string, _ttlSeconds?: number): Promise<void> {
    void _ttlSeconds;
    this.items.set(jti, userId);
  }
  async consume(jti: string): Promise<string | null> {
    const userId = this.items.get(jti) ?? null;
    this.items.delete(jti);
    return userId;
  }
  async revoke(jti: string): Promise<void> {
    this.items.delete(jti);
  }
  async revokeAllForUser(userId: string): Promise<void> {
    this.revokeAllCalls.push(userId);
    for (const [jti, owner] of this.items.entries()) {
      if (owner === userId) this.items.delete(jti);
    }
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
}

/** Roles provider fake: returns a preset role set or throws to exercise fallback. */
export class FakeRolesProvider implements RolesProvider {
  public roles: string[] = [];
  public shouldThrow = false;
  public calls: string[] = [];

  async getRolesForUser(userId: string): Promise<string[]> {
    this.calls.push(userId);
    if (this.shouldThrow) {
      throw new Error('role-service unreachable');
    }
    return this.roles;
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
