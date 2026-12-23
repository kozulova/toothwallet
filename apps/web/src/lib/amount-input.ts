import { normalizeAmount, zeroAmount } from '@toothwallet/domain';

/**
 * Reads an amount as people type it. A comma or a point can separate the decimals. Separators for
 * thousands are never guessed, because "1,234" could mean two different amounts.
 */
export const toDecimalText = (text: string): string =>
  text.trim().replace(/^(\d*),(\d*)$/, '$1.$2');

/** The amount that will be saved, or undefined while it is not valid. */
export const readAmount = (text: string, currency: string): string | undefined =>
  normalizeAmount(toDecimalText(text), currency);

export type AmountProblem = 'INVALID_AMOUNT' | 'SEPARATORS' | 'TOO_MANY_DECIMALS' | 'NOT_POSITIVE';

/** Explains why an amount is not valid. */
export function amountProblem(text: string, currency: string): AmountProblem {
  const decimal = toDecimalText(text);
  if (!/^\d+(\.\d+)?$/.test(decimal)) {
    if (/^-\d/.test(decimal)) return 'NOT_POSITIVE';
    return /^\d+([\s.,'’]\d+)+$/.test(decimal) ? 'SEPARATORS' : 'INVALID_AMOUNT';
  }
  return (decimal.split('.')[1]?.length ?? 0) > decimalPlaces(currency)
    ? 'TOO_MANY_DECIMALS'
    : 'NOT_POSITIVE';
}

export const decimalPlaces = (currency: string): number =>
  zeroAmount(currency).split('.')[1]?.length ?? 0;
