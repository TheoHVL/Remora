import { describe, expect, it } from 'vitest';
import { formatDuration, formatSize, formatWhen } from './history-format.js';

/** Shows the key and its parameters, to check what is chosen without the real texts. */
const t = (key: string, params: Record<string, string> = {}) =>
  [key, ...Object.values(params)].join(' ');

describe('formatWhen', () => {
  const now = new Date(2026, 11, 17, 15, 0).getTime();

  it('says today, yesterday, or the date', () => {
    expect(formatWhen(new Date(2026, 11, 17, 10, 42).getTime(), now, 'fr', t)).toBe(
      'history.today 10:42',
    );
    expect(formatWhen(new Date(2026, 11, 16, 16, 5).getTime(), now, 'fr', t)).toBe(
      'history.yesterday 16:05',
    );
    expect(formatWhen(new Date(2026, 11, 2, 9, 10).getTime(), now, 'fr', t)).toBe(
      'history.date 2 déc. 09:10',
    );
  });

  it('adds the year for an older date', () => {
    expect(formatWhen(new Date(2025, 11, 2, 9, 10).getTime(), now, 'fr', t)).toContain('2025');
  });
});

describe('formatDuration', () => {
  it('rounds to the minute', () => {
    expect(formatDuration(20_000, t)).toBe('history.lessThanMinute');
    expect(formatDuration(12 * 60_000, t)).toBe('history.minutes 12');
    expect(formatDuration(65 * 60_000, t)).toBe('history.hours 1 05');
  });
});

describe('formatSize', () => {
  it('writes sizes with the units of each language', () => {
    expect(formatSize(512, 'fr')).toBe('512\u00a0o');
    expect(formatSize(12.3 * 1024 * 1024, 'fr')).toBe('12,3\u00a0Mo');
    expect(formatSize(12.3 * 1024 * 1024, 'en')).toBe('12.3\u00a0MB');
    expect(formatSize(2 * 1024 ** 3, 'en')).toBe('2\u00a0GB');
  });
});
