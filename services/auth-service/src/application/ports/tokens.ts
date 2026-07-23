/**
 * Injection tokens (DI keys) for the application ports. Using symbols keeps the
 * wiring explicit and avoids leaking concrete classes into the domain/use-case
 * layers, honoring the dependency-inversion rule.
 */
export const CREDENTIAL_REPOSITORY = Symbol('CREDENTIAL_REPOSITORY');
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
export const TOKEN_SIGNER = Symbol('TOKEN_SIGNER');
export const TOKEN_DENYLIST = Symbol('TOKEN_DENYLIST');
export const REFRESH_TOKEN_STORE = Symbol('REFRESH_TOKEN_STORE');
export const EVENT_PUBLISHER = Symbol('EVENT_PUBLISHER');
export const ROLES_PROVIDER = Symbol('ROLES_PROVIDER');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
export const CLOCK = Symbol('CLOCK');
export const AUTH_CONFIG = Symbol('AUTH_CONFIG');
export const LOGGER = Symbol('LOGGER');
