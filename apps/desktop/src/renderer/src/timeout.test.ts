import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withTimeout } from './timeout.js';

describe('withTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves with the value when the promise settles in time', async () => {
    await expect(withTimeout(Promise.resolve(42), 1_000, 'too slow')).resolves.toBe(42);
  });

  it('passes on the error of a rejected promise', async () => {
    await expect(
      withTimeout(Promise.reject(new Error('refused')), 1_000, 'too slow'),
    ).rejects.toThrow('refused');
  });

  it('rejects when the promise never settles', async () => {
    const neverSettles = new Promise<never>(() => undefined);
    const result = withTimeout(neverSettles, 1_000, 'too slow');
    vi.advanceTimersByTime(1_000);
    await expect(result).rejects.toThrow('too slow');
  });
});
