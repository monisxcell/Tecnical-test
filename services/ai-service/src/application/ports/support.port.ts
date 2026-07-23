/** Monotonic-ish wall clock, injected so use cases stay deterministic in tests. */
export interface Clock {
  /** Current time in epoch milliseconds (used to measure request latency). */
  now(): number;
}

/** Generates identifiers (chunk ids, request ids). */
export interface IdGenerator {
  uuid(): string;
}
