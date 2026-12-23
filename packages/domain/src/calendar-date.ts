/**
 * Visit and payment dates are calendar dates, "YYYY-MM-DD", without time or time zone. They stay
 * strings, because a Date could move to another day when the time zone changes.
 */
const EARLIEST_DATE = '1900-01-01';

const PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * True for a date later than tomorrow in UTC. The extra day is for users ahead of UTC, whose local
 * date can already be the next one.
 */
export function isFutureDate(value: string, now: Date): boolean {
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return value > tomorrow.toISOString().slice(0, 10);
}

/** The calendar date of a moment on this computer or device, in its own time zone. */
export function localDate(moment: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

/** The month `count` months before `month`, both as "YYYY-MM". */
export function monthsBefore(month: string, count: number): string {
  const date = new Date(`${month}-01T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() - count);
  return date.toISOString().slice(0, 'YYYY-MM'.length);
}

/** Every month from `first` to `last`, both included, as "YYYY-MM". */
export function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year = 0, month = 0] = first.split('-').map(Number);
  for (let current = first; current <= last;) {
    months.push(current);
    month += 1;
    if (month > 12) [year, month] = [year + 1, 1];
    current = `${year}-${String(month).padStart(2, '0')}`;
  }
  return months;
}

/** True for a real date from 1900 onwards. "2026-02-30" is not one. */
export function isCalendarDate(value: string): boolean {
  if (!PATTERN.test(value) || value < EARLIEST_DATE) return false;

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
