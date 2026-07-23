/**
 * Base class for domain errors. Framework-agnostic: the interface layer
 * maps these to transport-specific responses (HTTP status codes).
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidRoleNameError extends DomainError {
  readonly code = 'INVALID_ROLE_NAME';
  constructor(reason: string) {
    super(`Invalid role name: ${reason}`);
  }
}

export class InvalidRoleDescriptionError extends DomainError {
  readonly code = 'INVALID_ROLE_DESCRIPTION';
  constructor(reason: string) {
    super(`Invalid role description: ${reason}`);
  }
}

export class InvalidPermissionError extends DomainError {
  readonly code = 'INVALID_PERMISSION';
  constructor(value: string) {
    super(`Unknown permission: "${value}"`);
  }
}

export class RoleNameAlreadyInUseError extends DomainError {
  readonly code = 'ROLE_NAME_ALREADY_IN_USE';
  constructor(name: string) {
    super(`A role named "${name}" already exists`);
  }
}

export class RoleNotFoundError extends DomainError {
  readonly code = 'ROLE_NOT_FOUND';
  constructor(id: string) {
    super(`Role "${id}" was not found`);
  }
}

export class RoleAlreadyAssignedError extends DomainError {
  readonly code = 'ROLE_ALREADY_ASSIGNED';
  constructor() {
    super('The role is already assigned to this user');
  }
}

export class RoleAssignmentNotFoundError extends DomainError {
  readonly code = 'ROLE_ASSIGNMENT_NOT_FOUND';
  constructor() {
    super('The user does not have this role assigned');
  }
}

export class RoleInUseError extends DomainError {
  readonly code = 'ROLE_IN_USE';
  constructor(roleId: string, count: number) {
    super(`Role "${roleId}" is still assigned to ${count} user(s)`);
  }
}

export class InvalidUserIdError extends DomainError {
  readonly code = 'INVALID_USER_ID';
  constructor(reason: string) {
    super(`Invalid user id: ${reason}`);
  }
}

export class InvalidTokenError extends DomainError {
  readonly code = 'INVALID_TOKEN';
  constructor(message = 'Token is invalid or expired') {
    super(message);
  }
}
