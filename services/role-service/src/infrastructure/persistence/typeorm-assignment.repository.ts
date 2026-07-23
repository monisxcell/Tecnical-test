import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRoleAssignment } from '../../domain/entities/user-role-assignment.entity';
import { UserId } from '../../domain/value-objects/user-id.vo';
import { AssignmentRepository } from '../../application/ports/assignment-repository.port';
import { AssignmentMapper } from './assignment.mapper';
import { UserRoleAssignmentOrmEntity } from './user-role-assignment.orm-entity';

@Injectable()
export class TypeOrmAssignmentRepository implements AssignmentRepository {
  constructor(
    @InjectRepository(UserRoleAssignmentOrmEntity)
    private readonly repo: Repository<UserRoleAssignmentOrmEntity>,
  ) {}

  async find(
    userId: UserId,
    roleId: string,
  ): Promise<UserRoleAssignment | null> {
    const row = await this.repo.findOne({
      where: { userId: userId.toString(), roleId },
    });
    return row ? AssignmentMapper.toDomain(row) : null;
  }

  async listByUser(userId: UserId): Promise<UserRoleAssignment[]> {
    const rows = await this.repo.find({
      where: { userId: userId.toString() },
      order: { assignedAt: 'DESC' },
    });
    return rows.map(AssignmentMapper.toDomain);
  }

  async countByRole(roleId: string): Promise<number> {
    return this.repo.count({ where: { roleId } });
  }

  async save(assignment: UserRoleAssignment): Promise<void> {
    await this.repo.save(AssignmentMapper.toOrm(assignment));
  }

  async delete(id: string): Promise<void> {
    await this.repo.delete({ id });
  }
}
