import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Role } from '../../domain/entities/role.entity';
import { RoleName } from '../../domain/value-objects/role-name.vo';
import {
  Page,
  PageQuery,
  RoleRepository,
} from '../../application/ports/role-repository.port';
import { RoleMapper } from './role.mapper';
import { RoleOrmEntity } from './role.orm-entity';

@Injectable()
export class TypeOrmRoleRepository implements RoleRepository {
  constructor(
    @InjectRepository(RoleOrmEntity)
    private readonly repo: Repository<RoleOrmEntity>,
  ) {}

  async findById(id: string): Promise<Role | null> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? RoleMapper.toDomain(row) : null;
  }

  async findByName(name: RoleName): Promise<Role | null> {
    const row = await this.repo.findOne({ where: { name: name.toString() } });
    return row ? RoleMapper.toDomain(row) : null;
  }

  async findByIds(ids: string[]): Promise<Role[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.repo.find({ where: { id: In(ids) } });
    return rows.map(RoleMapper.toDomain);
  }

  async list(query: PageQuery): Promise<Page<Role>> {
    const [rows, total] = await this.repo.findAndCount({
      order: { createdAt: 'DESC' },
      skip: query.offset,
      take: query.limit,
    });
    return {
      items: rows.map(RoleMapper.toDomain),
      total,
      offset: query.offset,
      limit: query.limit,
    };
  }

  async save(role: Role): Promise<void> {
    await this.repo.save(RoleMapper.toOrm(role));
  }

  async delete(id: string): Promise<void> {
    await this.repo.delete({ id });
  }
}
