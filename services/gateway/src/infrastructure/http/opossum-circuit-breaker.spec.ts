import { CircuitOpenError } from '../../application/ports/circuit-breaker.port';
import {
  OpossumCircuitBreaker,
  OpossumCircuitBreakerRegistry,
} from './opossum-circuit-breaker';

const options = {
  timeoutMs: 100,
  errorThresholdPercentage: 50,
  resetTimeoutMs: 200,
  // High volume threshold so a single failure keeps the circuit closed.
  volumeThreshold: 20,
};

describe('OpossumCircuitBreaker', () => {
  it('returns the action result while closed', async () => {
    const breaker = new OpossumCircuitBreaker('user', options);
    const result = await breaker.execute(() => Promise.resolve('ok'));
    expect(result).toBe('ok');
  });

  it('propagates the action error while closed', async () => {
    const breaker = new OpossumCircuitBreaker('user', options);
    await expect(
      breaker.execute(() => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom');
  });

  it('opens after repeated failures and then fails fast', async () => {
    const breaker = new OpossumCircuitBreaker('user', {
      ...options,
      volumeThreshold: 1,
      errorThresholdPercentage: 1,
    });

    // Drive failures to trip the breaker.
    for (let i = 0; i < 5; i++) {
      await breaker
        .execute(() => Promise.reject(new Error('down')))
        .catch(() => undefined);
    }

    await expect(
      breaker.execute(() => Promise.resolve('should-not-run')),
    ).rejects.toBeInstanceOf(CircuitOpenError);
  });
});

describe('OpossumCircuitBreakerRegistry', () => {
  it('returns the same breaker instance per service name', () => {
    const registry = new OpossumCircuitBreakerRegistry(options);
    const a = registry.for('user');
    const b = registry.for('user');
    const c = registry.for('role');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
