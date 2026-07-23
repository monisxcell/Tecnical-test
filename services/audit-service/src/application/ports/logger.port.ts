/**
 * Minimal logging abstraction so the application layer stays free of any
 * concrete logging framework (dependency-inversion rule, architecture doc 4.2).
 * Infrastructure provides an adapter (e.g. backed by pino/Nest Logger).
 */
export interface LoggerPort {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}
