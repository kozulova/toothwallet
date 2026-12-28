import { afterEach, describe, expect, it, vi } from 'vitest';

import { isCalendarDate, localDate, monthsBefore } from './calendar-date.js';
import { normalizeEmail } from './users.js';
import { comparableName } from './clinic-names.js';
import { CURRENCY_CODES, isCurrencyCode, normalizeAmount } from './money.js';
import { LANGUAGES } from './language.js';
import { isPrimaryTooth, isTooth, PERMANENT_TEETH, PRIMARY_TEETH, toothName } from './teeth.js';

describe('TTH-1, FAM-18: FDI teeth', () => {
  it('has 20 baby teeth, 5 in each quadrant', () => {
    expect(PRIMARY_TEETH).toEqual(
      [
        [51, 52, 53, 54, 55],
        [61, 62, 63, 64, 65],
        [71, 72, 73, 74, 75],
        [81, 82, 83, 84, 85],
      ].flat(),
    );
    expect(PRIMARY_TEETH.every(isPrimaryTooth)).toBe(true);
    expect(PERMANENT_TEETH.some(isPrimaryTooth)).toBe(false);
  });

  it('has 32 permanent teeth, 8 in each quadrant', () => {
    expect(PERMANENT_TEETH).toHaveLength(32);
    expect(new Set(PERMANENT_TEETH).size).toBe(32);
  });

  it.each([11, 18, 21, 28, 31, 38, 41, 48, 51, 55, 61, 65, 71, 75, 81, 85])(
    'accepts %i',
    (tooth) => {
      expect(isTooth(tooth)).toBe(true);
    },
  );

  // 1 and 20 are US numbers. Baby teeth have no 6, 7 or 8.
  it.each([0, 1, 10, 19, 20, 29, 32.5, 39, 40, 49, 50, 56, 66, 70, 78, 86, 91, -11, NaN])(
    'rejects %d',
    (tooth) => {
      expect(isTooth(tooth)).toBe(false);
    },
  );
});

describe('dates on this computer', () => {
  afterEach(() => vi.unstubAllEnvs());

  // The same moment is in two months, so only the user's own time zone gives the right one.
  it.each([
    ['Pacific/Auckland', '2027-01-01'],
    ['America/Los_Angeles', '2026-12-31'],
  ])('uses the time zone %s', (timeZone, date) => {
    vi.stubEnv('TZ', timeZone);
    expect(localDate(new Date('2026-12-31T18:00:00Z'))).toBe(date);
  });

  it('counts months back across a year', () => {
    expect(monthsBefore('2026-12', 11)).toBe('2026-01');
    expect(monthsBefore('2026-03', 11)).toBe('2025-04');
    expect(monthsBefore('2026-01', 0)).toBe('2026-01');
  });
});

describe('normalizeEmail', () => {
  it('ignores letter case and surrounding spaces, but not dots or tags', () => {
    expect(normalizeEmail(' Ann.Lee+Dental@Example.COM ')).toBe('ann.lee+dental@example.com');
  });
});

describe('comparableName', () => {
  it.each(['SmileClinic', 'smile-clinic', ' Smile  Clínic. '])('finds "%s"', (name) => {
    expect(comparableName(name)).toBe(comparableName('Smile Clinic'));
  });

  it('keeps other alphabets', () => {
    expect(comparableName('Стоматолог 1')).not.toBe(comparableName('Стоматолог 2'));
  });
});

describe('currencies', () => {
  it('has no duplicates and only three-letter codes', () => {
    expect(new Set(CURRENCY_CODES).size).toBe(CURRENCY_CODES.length);
    expect(CURRENCY_CODES.every((code) => /^[A-Z]{3}$/.test(code))).toBe(true);
  });

  it.each(['USD', 'EUR', 'JPY', 'KWD', 'XCG', 'BGN'])('accepts %s', (code) => {
    expect(isCurrencyCode(code)).toBe(true);
  });

  it.each(['', 'usd', 'US', 'EURO', 'XXX', 'XAU', 'ZZZ', 'ANG'])('rejects "%s"', (code) => {
    expect(isCurrencyCode(code)).toBe(false);
  });
});

describe('EXP-4: normalizeAmount', () => {
  it.each([
    ['120.5', 'EUR', '120.50'],
    ['120', 'EUR', '120.00'],
    ['0.01', 'USD', '0.01'],
    ['1200', 'JPY', '1200'],
    ['12.5', 'KWD', '12.500'],
    ['007.10', 'EUR', '7.10'],
    ['999999999999.99', 'EUR', '999999999999.99'],
  ])('turns %s %s into %s', (amount, currency, expected) => {
    expect(normalizeAmount(amount, currency)).toBe(expected);
  });

  it.each([
    ['0', 'EUR'],
    ['0.00', 'EUR'],
    ['-5', 'EUR'],
    ['1.005', 'EUR'],
    ['100.0', 'JPY'],
    ['1.0001', 'KWD'],
    ['1,50', 'EUR'],
    ['1e3', 'EUR'],
    ['.5', 'EUR'],
    ['5.', 'EUR'],
    [' 5', 'EUR'],
    ['NaN', 'EUR'],
    ['', 'EUR'],
    ['1000000000000', 'EUR'],
    ['10', 'XXX'],
  ])('rejects "%s" %s', (amount, currency) => {
    expect(normalizeAmount(amount, currency)).toBeUndefined();
  });
});

describe('isCalendarDate', () => {
  it.each(['1900-01-01', '2024-02-29', '2026-12-23'])('accepts %s', (date) => {
    expect(isCalendarDate(date)).toBe(true);
  });

  it.each([
    '1899-12-31',
    '2026-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-1-1',
    '23/12/2026',
    '2026-12-23T00:00:00Z',
    '',
  ])('rejects "%s"', (date) => {
    expect(isCalendarDate(date)).toBe(false);
  });
});

describe('TTH-4: toothName', () => {
  it.each([
    [16, 'upper right first molar'],
    [21, 'upper left central incisor'],
    [33, 'lower left canine'],
    [48, 'lower right third molar'],
    [51, 'upper right central baby incisor'],
    [63, 'upper left baby canine'],
    [74, 'lower left first baby molar'],
    [85, 'lower right second baby molar'],
  ])('%i is the %s', (tooth, name) => {
    expect(toothName(tooth)).toBe(name);
  });

  it('gives every tooth its own name', () => {
    for (const language of LANGUAGES) {
      const names = [...PERMANENT_TEETH, ...PRIMARY_TEETH].map((tooth) =>
        toothName(tooth, language),
      );
      expect(new Set(names).size, language).toBe(52);
    }
  });

  it.each([
    [16, 'верхній правий перший моляр'],
    [23, 'верхнє ліве ікло'],
    [48, 'нижній правий третій моляр'],
    [73, 'нижнє ліве молочне ікло'],
    [81, 'нижній правий центральний молочний різець'],
  ])('%i is the %s in Ukrainian', (tooth, name) => {
    expect(toothName(tooth, 'uk')).toBe(name);
  });
});
