import { EdgeThrottlerGuard } from './edge-throttler.guard';

/** Exposes the protected getTracker for testing. */
class TestableGuard extends EdgeThrottlerGuard {
  track(req: unknown): Promise<string> {
    return this.getTracker(req as never);
  }
}

describe('EdgeThrottlerGuard.getTracker', () => {
  // Constructed with empty deps: getTracker does not touch them.
  const guard = new TestableGuard(
    undefined as never,
    undefined as never,
    undefined as never,
  );

  it('keys on the verified req.ip (from the single trusted proxy hop)', async () => {
    await expect(
      guard.track({ ip: '203.0.113.7', socket: { remoteAddress: '10.0.0.1' } }),
    ).resolves.toBe('203.0.113.7');
  });

  it('falls back to the raw TCP peer when no proxy-derived ip exists', async () => {
    await expect(
      guard.track({ socket: { remoteAddress: '10.0.0.9' } }),
    ).resolves.toBe('10.0.0.9');
  });

  it('never derives the key from a client X-Forwarded-For header', async () => {
    // Rotating XFF must not change the tracker: it is not consulted at all.
    const tracker = await guard.track({
      ip: '203.0.113.7',
      headers: { 'x-forwarded-for': 'rotating-spoof' },
      socket: { remoteAddress: '10.0.0.1' },
    });
    expect(tracker).toBe('203.0.113.7');
  });

  it('returns a stable placeholder when no address is available', async () => {
    await expect(guard.track({})).resolves.toBe('unknown');
  });
});
