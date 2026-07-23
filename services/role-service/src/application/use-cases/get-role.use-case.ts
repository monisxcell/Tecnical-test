import { RoleNotFoundError } from '../../domain/errors/domain-error';
import { RoleView, toRoleView } from '../dto/role.view';
import { RoleRepository } from '../ports/role-repository.port';

/**
 * Reads a single role by id. `404` (via {@link RoleNotFoundError}) when it does
 * not exist.
 */
export class GetRoleUseCase {
  constructor(private readonly roles: RoleRepository) {}

  async execute(id: string): Promise<RoleView> {
    const role = await this.roles.findById(id);
    if (!role) {
      throw new RoleNotFoundError(id);
    }
    return toRoleView(role);
  }
}
