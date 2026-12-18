/**
 * Dates and durations of the history, in words: "Today at 10:42", "12 min".
 * No DOM here, so they can be unit tested; the words come from i18n.ts (`t`).
 */

type Translate = (key: HistoryTextKey, params?: Record<string, string>) => string;

export type HistoryTextKey =
  | 'history.today'
  | 'history.yesterday'
  | 'history.date'
  | 'history.lessThanMinute'
  | 'history.minutes'
  | 'history.hours';

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** When a session started, relative to now when it is recent ("Yesterday at 16:05"). */
export function formatWhen(time: number, now: number, locale: string, t: Translate): string {
  const date = new Date(time);
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
    date,
  );
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(date, today)) return t('history.today', { time: clock });
  if (sameDay(date, yesterday)) return t('history.yesterday', { time: clock });
  const day = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }),
  }).format(date);
  return t('history.date', { date: day, time: clock });
}

/** How long a session lasted: "less than a minute", "12 min", "1 h 05". */
export function formatDuration(ms: number, t: Translate): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return t('history.lessThanMinute');
  if (minutes < 60) return t('history.minutes', { minutes: String(minutes) });
  return t('history.hours', {
    hours: String(Math.floor(minutes / 60)),
    minutes: String(minutes % 60).padStart(2, '0'),
  });
}

const SIZE_UNITS: Record<string, readonly string[]> = {
  fr: ['o', 'Ko', 'Mo', 'Go'],
  en: ['B', 'KB', 'MB', 'GB'],
};

/** A file's size as the system shows it: "12,3 Mo" in French, "12.3 MB" in English. */
export function formatSize(bytes: number, locale: string): string {
  const units = SIZE_UNITS[locale.slice(0, 2)] ?? SIZE_UNITS.en ?? [];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: unit === 0 ? 0 : 1 });
  return `${number.format(value)}\u00a0${units[unit] ?? ''}`;
}
