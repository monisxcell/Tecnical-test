import { Email } from '../value-objects/email.vo';
import { Credential } from './credential.entity';

describe('Credential', () => {
  const now = new Date('2026-07-21T10:00:00Z');

  it('registers with matching created/updated timestamps', () => {
    const cred = Credential.register({
      id: 'user-1',
      email: Email.create('user@acme.com'),
      passwordHash: 'hash',
      now,
    });
    expect(cred.id).toBe('user-1');
    expect(cred.email.toString()).toBe('user@acme.com');
    expect(cred.passwordHash).toBe('hash');
    expect(cred.createdAt).toEqual(now);
    expect(cred.updatedAt).toEqual(now);
  });

  it('rehydrates from persisted props', () => {
    const cred = Credential.rehydrate({
      id: 'user-2',
      email: Email.create('a@b.com'),
      passwordHash: 'h',
      createdAt: now,
      updatedAt: now,
    });
    expect(cred.id).toBe('user-2');
  });

  it('updates hash and updatedAt on password change', () => {
    const later = new Date('2026-07-22T10:00:00Z');
    const cred = Credential.register({
      id: 'user-1',
      email: Email.create('user@acme.com'),
      passwordHash: 'old',
      now,
    });
    cred.changePassword('new-hash', later);
    expect(cred.passwordHash).toBe('new-hash');
    expect(cred.updatedAt).toEqual(later);
    expect(cred.createdAt).toEqual(now);
  });
});
