import { localDate } from '@toothwallet/domain';
import type { CurrencyTotalDto } from '@toothwallet/shared';

import type { DateFormat } from './settings';

const LOCALE = 'en';

const decimalsOf = (amount: string) => amount.split('.')[1]?.length ?? 0;

/**
 * Formats a decimal string exactly: Intl receives the text, never a JavaScript number. The number
 * of decimals comes from the amount, because Intl would round some currencies, such as HUF.
 */
export function formatMoney(
  amount: string,
  currency: string,
  { withCode = true }: { withCode?: boolean } = {},
): string {
  const digits = decimalsOf(amount);
  const options = { minimumFractionDigits: digits, maximumFractionDigits: digits };
  const parts = new Intl.NumberFormat(LOCALE, {
    ...options,
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).formatToParts(amount as `${number}`);

  // Some currencies have no symbol. The code is then shown once.
  const hasSymbol = parts.some(({ type, value }) => type === 'currency' && value !== currency);
  const text = hasSymbol
    ? parts.map(({ value }) => value).join('')
    : new Intl.NumberFormat(LOCALE, options).format(amount as `${number}`);
  return withCode ? `${text} ${currency}` : text;
}

/** Short label for a chart axis, such as "$500" or "$1.5K". Not for exact amounts. */
export function formatAxisAmount(value: number, currency: string): string {
  return new Intl.NumberFormat(LOCALE, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: 'compact',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value);
}

/** The preferred currency first, then alphabetically. Never by amount. */
export function sortTotals<T extends Pick<CurrencyTotalDto, 'currency'>>(
  totals: readonly T[],
  preferred: string,
): T[] {
  const rank = ({ currency }: T) => (currency === preferred ? '' : currency);
  return [...totals].sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
}

const currencyNames = new Intl.DisplayNames([LOCALE], { type: 'currency' });
export const currencyName = (code: string): string => currencyNames.of(code) ?? code;

// Calendar dates are only ever read as UTC, so they cannot move to another day.
const utc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' });
const shortMonth = utc({ month: 'short' });
const longMonth = utc({ month: 'long', year: 'numeric' });

/** Formats "YYYY-MM-DD" in the chosen format. */
export function formatDate(date: string, format: DateFormat): string {
  const [year = '', month = '', day = ''] = date.split('-');
  switch (format) {
    case 'dmy':
      return `${day}/${month}/${year}`;
    case 'mdy':
      return `${month}/${day}/${year}`;
    case 'iso':
      return date;
    default:
      return `${Number(day)} ${shortMonth.format(new Date(date))} ${year}`;
  }
}

/** "December 2026" for "2026-12". */
export const formatMonth = (month: string): string => longMonth.format(new Date(`${month}-01`));

/** "Dec" for "2026-12". */
export const formatShortMonth = (month: string): string =>
  shortMonth.format(new Date(`${month}-01`));

/** Today on this device. */
export const today = (): string => localDate(new Date());

/** Full years between two calendar dates. */
export function ageOn(date: string, dateOfBirth: string): number {
  const years = Number(date.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  const hadBirthday = date.slice(5) >= dateOfBirth.slice(5);
  return hadBirthday ? years : years - 1;
}

/** The calendar date of a moment, on this device. */
export const localDay = (timestamp: string): string => localDate(new Date(timestamp));

export function formatFileSize(bytes: number): string {
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1_000, 'KB'] : [bytes / 1_000_000, 'MB'];
  return `${Math.max(1, Math.round(value))} ${unit}`;
}
