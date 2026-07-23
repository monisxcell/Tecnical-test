import { Argon2PasswordHasher } from './argon2-password-hasher';

describe('Argon2PasswordHasher', () => {
  const hasher = new Argon2PasswordHasher();

  it('produces a verifiable argon2id hash different from the plaintext', async () => {
    const hash = await hasher.hash('secret123');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain('secret123');
    await expect(hasher.verify(hash, 'secret123')).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hasher.hash('secret123');
    await expect(hasher.verify(hash, 'wrong')).resolves.toBe(false);
  });

  it('returns false for a malformed hash instead of throwing', async () => {
    await expect(hasher.verify('not-a-hash', 'secret123')).resolves.toBe(false);
  });
});
