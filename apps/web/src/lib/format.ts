import { type Language, localDate, toothName as toothNameIn } from '@toothwallet/domain';
import type { CurrencyTotalDto } from '@toothwallet/shared';

import { currentLanguage, type DateFormat } from './settings';

/** Creates something once for each language, because Intl objects are slow to create. */
function perLanguage<T>(create: (language: Language) => T): () => T {
  const created = new Map<Language, T>();
  return () => {
    const language = currentLanguage();
    const value = created.get(language) ?? create(language);
    created.set(language, value);
    return value;
  };
}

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
  const parts = new Intl.NumberFormat(currentLanguage(), {
    ...options,
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).formatToParts(amount as `${number}`);

  // Some currencies have no symbol. The code is then shown once.
  const hasSymbol = parts.some(({ type, value }) => type === 'currency' && value !== currency);
  const text = hasSymbol
    ? parts.map(({ value }) => value).join('')
    : new Intl.NumberFormat(currentLanguage(), options).format(amount as `${number}`);
  return withCode ? `${text} ${currency}` : text;
}

/** Short label for a chart axis, such as "$500" or "$1.5K". Not for exact amounts. */
export function formatAxisAmount(value: number, currency: string): string {
  return new Intl.NumberFormat(currentLanguage(), {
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

const currencyNames = perLanguage(
  (language) => new Intl.DisplayNames([language], { type: 'currency' }),
);
export const currencyName = (code: string): string => currencyNames().of(code) ?? code;

/** "upper right first molar" for 16 */
export const toothName = (toothNumber: number): string =>
  toothNameIn(toothNumber, currentLanguage());

// Calendar dates are only ever read as UTC, so they cannot move to another day.
const utc = (options: Intl.DateTimeFormatOptions) =>
  perLanguage((language) => new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' }));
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
      return `${Number(day)} ${shortMonth().format(new Date(date))} ${year}`;
  }
}

/** Ukrainian writes months in lower case, but these stand alone, like a title. */
const startWithCapital = (text: string): string =>
  text.charAt(0).toLocaleUpperCase(currentLanguage()) + text.slice(1);

/** "December 2026" for "2026-12". */
export const formatMonth = (month: string): string =>
  startWithCapital(longMonth().format(new Date(`${month}-01`)));

/** "Dec" for "2026-12". */
export const formatShortMonth = (month: string): string =>
  shortMonth().format(new Date(`${month}-01`));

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
  const [kilobytes, megabytes] = currentLanguage() === 'uk' ? ['КБ', 'МБ'] : ['KB', 'MB'];
  const [value, unit] =
    bytes < 1_000_000 ? [bytes / 1_000, kilobytes] : [bytes / 1_000_000, megabytes];
  return `${Math.max(1, Math.round(value))} ${unit}`;
}
