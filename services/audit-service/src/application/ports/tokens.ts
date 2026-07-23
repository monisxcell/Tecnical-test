/**
 * Injection tokens (DI keys) for the application ports. Using symbols keeps the
 * wiring explicit and avoids leaking concrete classes into the domain/use-case
 * layers, honoring the dependency-inversion rule (architecture doc 4.2).
 */
export const AUDIT_REPOSITORY = Symbol('AUDIT_REPOSITORY');
export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');
export const CLOCK = Symbol('CLOCK');
export const LOGGER = Symbol('LOGGER');
