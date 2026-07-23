import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../domain/entities/user.entity';
import { Email } from '../../domain/value-objects/email.vo';
import {
  Page,
  PageQuery,
  UserRepository,
} from '../../application/ports/user-repository.port';
import { UserMapper } from './user.mapper';
import { UserOrmEntity } from './user.orm-entity';

@Injectable()
export class TypeOrmUserRepository implements UserRepository {
  constructor(
    @InjectRepository(UserOrmEntity)
    private readonly repo: Repository<UserOrmEntity>,
  ) {}

  async findById(id: string): Promise<User | null> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? UserMapper.toDomain(row) : null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    const row = await this.repo.findOne({
      where: { email: email.toString() },
    });
    return row ? UserMapper.toDomain(row) : null;
  }

  async list(query: PageQuery): Promise<Page<User>> {
    const [rows, total] = await this.repo.findAndCount({
      where: query.active === undefined ? {} : { active: query.active },
      order: { createdAt: 'DESC' },
      skip: query.offset,
      take: query.limit,
    });
    return {
      items: rows.map(UserMapper.toDomain),
      total,
      offset: query.offset,
      limit: query.limit,
    };
  }

  async save(user: User): Promise<void> {
    await this.repo.save(UserMapper.toOrm(user));
  }
}
