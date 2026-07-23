import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Credential } from '../../domain/entities/credential.entity';
import { Email } from '../../domain/value-objects/email.vo';
import { CredentialRepository } from '../../application/ports/credential-repository.port';
import { CredentialMapper } from './credential.mapper';
import { CredentialOrmEntity } from './credential.orm-entity';

@Injectable()
export class TypeOrmCredentialRepository implements CredentialRepository {
  constructor(
    @InjectRepository(CredentialOrmEntity)
    private readonly repo: Repository<CredentialOrmEntity>,
  ) {}

  async findByEmail(email: Email): Promise<Credential | null> {
    const row = await this.repo.findOne({
      where: { email: email.toString() },
    });
    return row ? CredentialMapper.toDomain(row) : null;
  }

  async findById(id: string): Promise<Credential | null> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? CredentialMapper.toDomain(row) : null;
  }

  async save(credential: Credential): Promise<void> {
    await this.repo.save(CredentialMapper.toOrm(credential));
  }
}
