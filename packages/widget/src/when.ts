import type { CopyKey } from './i18n.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Past a week, "12d ago" is arithmetic for the reader; a date is not. */
const RELATIVE_MS = 7 * DAY;

const DATES = new Map<string, Intl.DateTimeFormat>();

/**
 * When something happened, as a card says it: how long ago while that is still
 * the useful answer, the date once it is not. Returns a key rather than a
 * sentence, because the unit differs per language.
 *
 * @example
 * whenLabel(Date.now() - 5 * 60_000, 'nl')   // → { key: 'time.min', vars: { n: '5' } }
 * whenLabel(Date.now() - 30 * 86_400_000, 'nl')  // → { date: '14 sep' }
 */
export function whenLabel(
  ts: number,
  locale: string,
  now = Date.now(),
): { key: CopyKey; vars: { n: string } } | { date: string } {
  const ago = Math.max(0, now - ts);
  if (ago >= RELATIVE_MS) return { date: dateLabel(ts, locale) };
  if (ago < MINUTE) return { key: 'time.now', vars: { n: '0' } };
  if (ago < HOUR) return { key: 'time.min', vars: { n: String(Math.floor(ago / MINUTE)) } };
  if (ago < DAY) return { key: 'time.hour', vars: { n: String(Math.floor(ago / HOUR)) } };
  return { key: 'time.day', vars: { n: String(Math.floor(ago / DAY)) } };
}

/** The day, short, in the board's language: "3 Oct", "3 okt". */
export function dateLabel(ts: number, locale: string): string {
  let format = DATES.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
    DATES.set(locale, format);
  }
  return format.format(new Date(ts)).replace('.', '');
}

const SINCE = new Map<string, Intl.RelativeTimeFormat>();

/**
 * How long ago, in words, in the board's language: "today", "yesterday",
 * "3 weeks ago", "3 months ago". For a line like "First post 3 months ago",
 * where the date itself would be more than anybody asked.
 *
 * @example
 * sinceLabel(Date.now() - 95 * 86_400_000, 'en')   // → '3 months ago'
 */
export function sinceLabel(ts: number, locale: string, now = Date.now()): string {
  let format = SINCE.get(locale);
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    SINCE.set(locale, format);
  }
  const days = Math.floor(Math.max(0, now - ts) / DAY);
  if (days < 7) return format.format(-days, 'day');
  if (days < 30) return format.format(-Math.floor(days / 7), 'week');
  if (days < 365) return format.format(-Math.floor(days / 30), 'month');
  return format.format(-Math.floor(days / 365), 'year');
}
