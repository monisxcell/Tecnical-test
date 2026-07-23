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

export class InvalidEmailError extends DomainError {
  readonly code = 'INVALID_EMAIL';
  constructor(value: string) {
    super(`Invalid email format: "${value}"`);
  }
}

export class InvalidUserNameError extends DomainError {
  readonly code = 'INVALID_USER_NAME';
  constructor(reason: string) {
    super(`Invalid user name: ${reason}`);
  }
}

export class EmailAlreadyInUseError extends DomainError {
  readonly code = 'EMAIL_ALREADY_IN_USE';
  constructor() {
    super('A user profile with this email already exists');
  }
}

export class UserNotFoundError extends DomainError {
  readonly code = 'USER_NOT_FOUND';
  constructor(id: string) {
    super(`User "${id}" was not found`);
  }
}

export class UserAlreadyInactiveError extends DomainError {
  readonly code = 'USER_ALREADY_INACTIVE';
  constructor() {
    super('User profile is already inactive');
  }
}

export class InvalidTokenError extends DomainError {
  readonly code = 'INVALID_TOKEN';
  constructor(message = 'Token is invalid or expired') {
    super(message);
  }
}
