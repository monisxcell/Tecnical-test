import { Repository } from 'typeorm';
import { Credential } from '../../domain/entities/credential.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { CredentialOrmEntity } from './credential.orm-entity';
import { TypeOrmCredentialRepository } from './typeorm-credential.repository';

describe('TypeOrmCredentialRepository', () => {
  let repo: jest.Mocked<Pick<Repository<CredentialOrmEntity>, 'findOne' | 'save'>>;
  let sut: TypeOrmCredentialRepository;

  beforeEach(() => {
    repo = { findOne: jest.fn(), save: jest.fn() } as any;
    sut = new TypeOrmCredentialRepository(repo as any);
  });

  const row = (): CredentialOrmEntity => {
    const r = new CredentialOrmEntity();
    r.id = 'user-1';
    r.email = 'user@acme.com';
    r.passwordHash = 'hash';
    r.createdAt = new Date('2026-07-21T10:00:00Z');
    r.updatedAt = r.createdAt;
    return r;
  };

  it('findByEmail returns a domain credential when found', async () => {
    repo.findOne.mockResolvedValue(row());
    const result = await sut.findByEmail(Email.create('user@acme.com'));
    expect(repo.findOne).toHaveBeenCalledWith({
      where: { email: 'user@acme.com' },
    });
    expect(result?.id).toBe('user-1');
  });

  it('findByEmail returns null when not found', async () => {
    repo.findOne.mockResolvedValue(null);
    expect(await sut.findByEmail(Email.create('x@y.com'))).toBeNull();
  });

  it('findById returns a domain credential when found', async () => {
    repo.findOne.mockResolvedValue(row());
    const result = await sut.findById('user-1');
    expect(repo.findOne).toHaveBeenCalledWith({ where: { id: 'user-1' } });
    expect(result?.email.toString()).toBe('user@acme.com');
  });

  it('save persists the mapped ORM entity', async () => {
    repo.save.mockResolvedValue(row() as any);
    const cred = Credential.register({
      id: 'user-1',
      email: Email.create('user@acme.com'),
      passwordHash: 'hash',
      now: new Date('2026-07-21T10:00:00Z'),
    });
    await sut.save(cred);
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'user-1', email: 'user@acme.com' }),
    );
  });
});
