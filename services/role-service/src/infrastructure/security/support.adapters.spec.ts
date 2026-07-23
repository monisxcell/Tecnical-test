import { SystemClock, UuidGenerator } from './support.adapters';

describe('support adapters', () => {
  it('UuidGenerator produces distinct UUID-shaped ids', () => {
    const gen = new UuidGenerator();
    const a = gen.uuid();
    const b = gen.uuid();
    expect(a).not.toBe(b);
    expect(a).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('SystemClock returns the current time', () => {
    const before = Date.now();
    const now = new SystemClock().now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
  });
});
