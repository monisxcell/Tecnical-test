/**
 * Injection tokens (DI keys) for the application ports. Using symbols keeps the
 * wiring explicit and avoids leaking concrete classes into the domain/use-case
 * layers, honoring the dependency-inversion rule.
 */
export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
export const USER_CACHE = Symbol('USER_CACHE');
export const EVENT_PUBLISHER = Symbol('EVENT_PUBLISHER');
export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
export const CLOCK = Symbol('CLOCK');
export const LOGGER = Symbol('LOGGER');
