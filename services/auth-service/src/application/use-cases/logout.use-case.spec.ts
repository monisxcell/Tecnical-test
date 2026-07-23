import { LogoutUseCase } from './logout.use-case';
import {
  FakeTokenSigner,
  FixedClock,
  InMemoryDenylist,
  InMemoryRefreshStore,
} from './__testing__/fakes';

describe('LogoutUseCase', () => {
  let signer: FakeTokenSigner;
  let denylist: InMemoryDenylist;
  let refreshStore: InMemoryRefreshStore;
  let clock: FixedClock;
  let useCase: LogoutUseCase;

  const encode = (claims: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(claims)).toString('base64');

  beforeEach(() => {
    clock = new FixedClock(new Date('2026-07-21T10:00:00Z'));
    signer = new FakeTokenSigner(() => clock.now());
    denylist = new InMemoryDenylist();
    refreshStore = new InMemoryRefreshStore();
    useCase = new LogoutUseCase(signer, denylist, refreshStore, clock);
  });

  it('denylists the access token jti with its remaining TTL', async () => {
    const accessToken = encode({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: [],
      type: 'access',
      jti: 'jti-access',
      expiresAt: new Date('2026-07-21T10:10:00Z'), // 600s remaining
    });

    await useCase.execute({ accessToken });

    expect(denylist.revoked.get('jti-access')).toBe(600);
  });

  it('also revokes the refresh token when provided', async () => {
    await refreshStore.save('jti-refresh', 'user-1', 604800);
    const accessToken = encode({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: [],
      type: 'access',
      jti: 'jti-access',
      expiresAt: new Date('2026-07-21T10:10:00Z'),
    });
    const refreshToken = encode({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: [],
      type: 'refresh',
      jti: 'jti-refresh',
      expiresAt: new Date('2026-07-28T10:00:00Z'),
    });

    await useCase.execute({ accessToken, refreshToken });

    expect(refreshStore.items.has('jti-refresh')).toBe(false);
    expect(denylist.revoked.has('jti-refresh')).toBe(true);
  });

  it('is idempotent for an invalid/expired token (no throw)', async () => {
    signer.failVerify = true;
    await expect(
      useCase.execute({ accessToken: 'garbage' }),
    ).resolves.toBeUndefined();
    expect(denylist.revoked.size).toBe(0);
  });
});
