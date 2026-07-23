/**
 * Injection tokens (DI keys) for the application ports. Using symbols keeps the
 * wiring explicit and avoids leaking concrete classes into the application
 * layer, honoring the dependency-inversion rule.
 */
export const LOGGER = Symbol('LOGGER');
export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');
export const HTTP_CLIENT = Symbol('HTTP_CLIENT');
export const CIRCUIT_BREAKER_REGISTRY = Symbol('CIRCUIT_BREAKER_REGISTRY');
