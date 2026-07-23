import { InvalidTokenError } from '../../domain/errors/domain-error';
import { AuthRoutingKeys } from '../../domain/events/domain-event';
import { AuthConfig } from '../ports/auth-config.port';
import { RefreshTokenUseCase } from './refresh-token.use-case';
import {
  FakeLogger,
  FakeRolesProvider,
  FakeTokenSigner,
  FixedClock,
  InMemoryDenylist,
  InMemoryRefreshStore,
  RecordingEventPublisher,
  SequentialIdGenerator,
} from './__testing__/fakes';

/** Decodes the opaque test token to read its claims (roles). */
function decode(token: string): { roles: string[]; subject: string } {
  return JSON.parse(Buffer.from(token, 'base64').toString('utf8'));
}

describe('RefreshTokenUseCase', () => {
  const config: AuthConfig = {
    accessTtlSeconds: 3600,
    refreshTtlSeconds: 604800,
  };
  let signer: FakeTokenSigner;
  let refreshStore: InMemoryRefreshStore;
  let denylist: InMemoryDenylist;
  let events: RecordingEventPublisher;
  let roles: FakeRolesProvider;
  let logger: FakeLogger;
  let clock: FixedClock;
  let useCase: RefreshTokenUseCase;

  const makeRefreshToken = (jti = 'jti-seed') =>
    Buffer.from(
      JSON.stringify({
        subject: 'user-1',
        email: 'user@acme.com',
        roles: ['reader'],
        type: 'refresh',
        jti,
        expiresAt: new Date('2026-07-28T10:00:00Z'),
      }),
    ).toString('base64');

  beforeEach(() => {
    clock = new FixedClock(new Date('2026-07-21T10:00:00Z'));
    signer = new FakeTokenSigner(() => clock.now());
    refreshStore = new InMemoryRefreshStore();
    denylist = new InMemoryDenylist();
    events = new RecordingEventPublisher();
    roles = new FakeRolesProvider();
    logger = new FakeLogger();
    useCase = new RefreshTokenUseCase(
      signer,
      refreshStore,
      denylist,
      events,
      roles,
      new SequentialIdGenerator(),
      clock,
      config,
      logger,
    );
  });

  it('rotates the token: revokes the old jti and issues a new pair', async () => {
    await refreshStore.save('jti-seed', 'user-1', 604800);

    const pair = await useCase.execute({
      refreshToken: makeRefreshToken('jti-seed'),
      ip: '203.0.113.10',
      traceId: 'trace-9',
    });

    expect(pair.accessToken).toBeDefined();
    expect(pair.refreshToken).toBeDefined();
    // old token gone from store and denylisted
    expect(refreshStore.items.has('jti-seed')).toBe(false);
    expect(denylist.revoked.has('jti-seed')).toBe(true);
    // a new refresh jti is now valid
    expect(refreshStore.items.size).toBe(1);
    expect(events.keys()).toContain(AuthRoutingKeys.TokenRefreshed);
  });

  it('re-resolves roles from role-service so a role change is reflected on refresh', async () => {
    await refreshStore.save('jti-seed', 'user-1', 604800);
    // The old token carried ['reader']; role-service now reports fresh roles.
    roles.roles = ['admin'];

    const pair = await useCase.execute({
      refreshToken: makeRefreshToken('jti-seed'),
      ip: null,
      traceId: null,
    });

    expect(roles.calls).toEqual(['user-1']);
    expect(decode(pair.accessToken).roles).toEqual(['admin']);
  });

  it('falls back to empty roles and warns when role-service is unreachable', async () => {
    await refreshStore.save('jti-seed', 'user-1', 604800);
    roles.shouldThrow = true;

    const pair = await useCase.execute({
      refreshToken: makeRefreshToken('jti-seed'),
      ip: null,
      traceId: null,
    });

    expect(decode(pair.accessToken).roles).toEqual([]);
    expect(logger.warns.length).toBe(1);
  });

  it('detects reuse of an already-rotated token and revokes the whole family', async () => {
    // Token passes signature + denylist checks but is no longer in the store
    // (already consumed) -> reuse -> revoke all refresh tokens for the subject.
    await expect(
      useCase.execute({
        refreshToken: makeRefreshToken('jti-seed'),
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidTokenError);
    expect(refreshStore.revokeAllCalls).toContain('user-1');
  });

  it('consumes the jti atomically: a second concurrent refresh fails', async () => {
    await refreshStore.save('jti-seed', 'user-1', 604800);

    const [first, second] = await Promise.allSettled([
      useCase.execute({
        refreshToken: makeRefreshToken('jti-seed'),
        ip: null,
        traceId: null,
      }),
      useCase.execute({
        refreshToken: makeRefreshToken('jti-seed'),
        ip: null,
        traceId: null,
      }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual(['fulfilled', 'rejected']);
    // The losing refresh triggered family revocation (reuse detection).
    expect(refreshStore.revokeAllCalls).toContain('user-1');
  });

  it('rejects a revoked refresh token', async () => {
    await refreshStore.save('jti-seed', 'user-1', 604800);
    await denylist.revoke('jti-seed', 100);
    await expect(
      useCase.execute({
        refreshToken: makeRefreshToken('jti-seed'),
        ip: null,
        traceId: null,
      }),
    ).rejects.toBeInstanceOf(InvalidTokenError);
  });

  it('rejects an access token presented at the refresh endpoint', async () => {
    signer.failVerify = false;
    const accessToken = Buffer.from(
      JSON.stringify({
        subject: 'user-1',
        email: 'user@acme.com',
        roles: [],
        type: 'access',
        jti: 'jti-access',
        expiresAt: new Date('2026-07-21T11:00:00Z'),
      }),
    ).toString('base64');

    await expect(
      useCase.execute({ refreshToken: accessToken, ip: null, traceId: null }),
    ).rejects.toBeInstanceOf(InvalidTokenError);
  });
});
