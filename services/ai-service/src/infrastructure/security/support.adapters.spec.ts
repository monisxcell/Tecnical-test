import { SystemClock, UuidGenerator } from './support.adapters';

describe('support adapters', () => {
  it('generates unique uuids', () => {
    const gen = new UuidGenerator();
    expect(gen.uuid()).not.toBe(gen.uuid());
  });

  it('returns epoch milliseconds from the clock', () => {
    const before = Date.now();
    const now = new SystemClock().now();
    expect(now).toBeGreaterThanOrEqual(before);
  });
});
