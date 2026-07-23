/**
 * Injection tokens for the application ports. Symbols avoid string collisions
 * and keep the wiring explicit in the composition root (app.module.ts).
 */
export const LOGGER = Symbol('LOGGER');
export const CLOCK = Symbol('CLOCK');
export const ID_GENERATOR = Symbol('ID_GENERATOR');
export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');
export const EMBEDDING_MODEL = Symbol('EMBEDDING_MODEL');
export const VECTOR_STORE = Symbol('VECTOR_STORE');
export const LLM_CLIENT = Symbol('LLM_CLIENT');
export const USER_DIRECTORY = Symbol('USER_DIRECTORY');
export const METRICS_RECORDER = Symbol('METRICS_RECORDER');
