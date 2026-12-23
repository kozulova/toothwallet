import { describe, expect, it } from 'vitest';

import { amountProblem, readAmount } from './amount-input';
import { formatDate, formatMoney, sortTotals } from './format';

describe('formatMoney', () => {
  it.each([
    ['2450.00', 'USD', '$2,450.00 USD'],
    ['320.00', 'EUR', '€320.00 EUR'],
    ['12000', 'JPY', '¥12,000 JPY'],
    ['12.500', 'KWD', '12.500 KWD'],
    // Intl alone would round these.
    ['1200.50', 'HUF', 'Ft1,200.50 HUF'],
    ['999999999999.99', 'USD', '$999,999,999,999.99 USD'],
  ])('%s %s is %s', (amount, currency, text) => {
    expect(formatMoney(amount, currency).replace(/\u00a0/g, '')).toBe(text);
  });
});

describe('amounts as people type them', () => {
  it.each([
    ['1234.5', 'EUR', '1234.50'],
    ['1234,5', 'EUR', '1234.50'],
    [' 12 ', 'JPY', '12'],
    ['1,234', 'KWD', '1.234'],
  ])('reads "%s" %s as %s', (text, currency, amount) => {
    expect(readAmount(text, currency)).toBe(amount);
  });

  it.each([
    ['1,234.50', 'EUR', 'SEPARATORS'],
    ['1 234', 'EUR', 'SEPARATORS'],
    ["1'234", 'CHF', 'SEPARATORS'],
    ['abc', 'EUR', 'INVALID_AMOUNT'],
    ['.5', 'EUR', 'INVALID_AMOUNT'],
    ['5 EUR', 'EUR', 'INVALID_AMOUNT'],
    ['1,234', 'EUR', 'TOO_MANY_DECIMALS'],
    ['1.5', 'JPY', 'TOO_MANY_DECIMALS'],
    ['0', 'EUR', 'NOT_POSITIVE'],
    ['-5', 'EUR', 'NOT_POSITIVE'],
  ])('explains why "%s" %s is refused: %s', (text, currency, problem) => {
    expect(readAmount(text, currency)).toBeUndefined();
    expect(amountProblem(text, currency)).toBe(problem);
  });
});

it('sorts currencies with the preferred one first, never by amount', () => {
  const totals = ['USD', 'EUR', 'JPY'].map((currency) => ({ currency }));

  expect(sortTotals(totals, 'JPY').map(({ currency }) => currency)).toEqual(['JPY', 'EUR', 'USD']);
});

it.each([
  ['text', '1 Dec 2026'],
  ['dmy', '01/12/2026'],
  ['mdy', '12/01/2026'],
  ['iso', '2026-12-01'],
] as const)('formats dates as %s', (format, text) => {
  expect(formatDate('2026-12-01', format)).toBe(text);
});
