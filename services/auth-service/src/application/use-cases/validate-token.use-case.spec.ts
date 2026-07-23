import { InvalidTokenError } from '../../domain/errors/domain-error';
import { ValidateTokenUseCase } from './validate-token.use-case';
import { FakeTokenSigner, InMemoryDenylist } from './__testing__/fakes';

describe('ValidateTokenUseCase', () => {
  let signer: FakeTokenSigner;
  let denylist: InMemoryDenylist;
  let useCase: ValidateTokenUseCase;

  const accessToken = Buffer.from(
    JSON.stringify({
      subject: 'user-1',
      email: 'user@acme.com',
      roles: ['reader'],
      type: 'access',
      jti: 'jti-access',
      expiresAt: new Date('2026-07-21T11:00:00Z'),
    }),
  ).toString('base64');

  beforeEach(() => {
    signer = new FakeTokenSigner();
    denylist = new InMemoryDenylist();
    useCase = new ValidateTokenUseCase(signer, denylist);
  });

  it('returns claims for a valid, non-revoked access token', async () => {
    const claims = await useCase.execute(accessToken);
    expect(claims.subject).toBe('user-1');
    expect(claims.roles).toEqual(['reader']);
  });

  it('rejects a revoked token', async () => {
    await denylist.revoke('jti-access', 100);
    await expect(useCase.execute(accessToken)).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });

  it('rejects a token that fails signature verification', async () => {
    signer.failVerify = true;
    await expect(useCase.execute('garbage')).rejects.toBeInstanceOf(
      InvalidTokenError,
    );
  });
});
