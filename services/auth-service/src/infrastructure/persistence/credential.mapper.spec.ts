import { Credential } from '../../domain/entities/credential.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { CredentialMapper } from './credential.mapper';
import { CredentialOrmEntity } from './credential.orm-entity';

describe('CredentialMapper', () => {
  const now = new Date('2026-07-21T10:00:00Z');

  it('maps a domain credential to an ORM row', () => {
    const cred = Credential.register({
      id: 'user-1',
      email: Email.create('User@Acme.com'),
      passwordHash: 'hash',
      now,
    });
    const row = CredentialMapper.toOrm(cred);
    expect(row).toBeInstanceOf(CredentialOrmEntity);
    expect(row.id).toBe('user-1');
    expect(row.email).toBe('user@acme.com');
    expect(row.passwordHash).toBe('hash');
  });

  it('rehydrates a domain credential from an ORM row (round-trip)', () => {
    const row = new CredentialOrmEntity();
    row.id = 'user-2';
    row.email = 'a@b.com';
    row.passwordHash = 'h';
    row.createdAt = now;
    row.updatedAt = now;

    const domain = CredentialMapper.toDomain(row);
    expect(domain.id).toBe('user-2');
    expect(domain.email.toString()).toBe('a@b.com');
    expect(CredentialMapper.toOrm(domain).email).toBe('a@b.com');
  });
});
