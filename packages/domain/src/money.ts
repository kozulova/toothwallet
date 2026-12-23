/**
 * Active ISO 4217 currencies grouped by decimal places. Source: ISO 4217 list one, September 2026.
 * Metals, funds, testing codes and accounting units are left out because nobody pays with them.
 */
const CODES_BY_DECIMALS: Record<number, string> = {
  0: 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF',
  2: `AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF
    CHF CNY COP CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD
    HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK
    MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD
    RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS
    UAH USD UYU UZS VED VES WST XCD XCG YER ZAR ZMW ZWG`,
  3: 'BHD IQD JOD KWD LYD OMR TND',
};

/** Replaced by the euro in 2023 (HRK) and 2026 (BGN). Accepted because old receipts still use them. */
const WITHDRAWN_CODES_BY_DECIMALS: Record<number, string> = { 2: 'BGN HRK' };

const DECIMALS = new Map<string, number>(
  [CODES_BY_DECIMALS, WITHDRAWN_CODES_BY_DECIMALS].flatMap((groups) =>
    Object.entries(groups).flatMap(([decimals, codes]) =>
      codes.split(/\s+/).map((code): [string, number] => [code, Number(decimals)]),
    ),
  ),
);

export const CURRENCY_CODES: readonly string[] = [...DECIMALS.keys()].sort();

export function isCurrencyCode(value: string): boolean {
  return DECIMALS.has(value);
}

/** Zero with the decimal places of the currency, such as "0.00" for EUR. */
export function zeroAmount(currency: string): string {
  return (0).toFixed(DECIMALS.get(currency) ?? 0);
}

const AMOUNT_PATTERN = /^(\d{1,12})(?:\.(\d+))?$/;

/** Whether a text is one plain decimal number, not a range, a guess or a number with separators. */
export const isPlainAmount = (amount: string): boolean => AMOUNT_PATTERN.test(amount);

/**
 * Returns the amount with exactly the decimal places of its currency: "120.5" EUR is "120.50".
 * Returns undefined if it is not a valid expense amount: not a plain decimal, not above zero, more
 * than 12 integer digits, more decimals than the currency has, or an unknown currency.
 *
 * Works on the text only, so no digit ever passes through a JavaScript number.
 */
export function normalizeAmount(amount: string, currency: string): string | undefined {
  const decimals = DECIMALS.get(currency);
  const match = AMOUNT_PATTERN.exec(amount);
  if (decimals === undefined || !match) return undefined;

  const integer = (match[1] ?? '').replace(/^0+(?=\d)/, '');
  const fraction = match[2] ?? '';
  if (fraction.length > decimals) return undefined;
  if (/^0*$/.test(integer + fraction)) return undefined;

  return decimals === 0 ? integer : `${integer}.${fraction.padEnd(decimals, '0')}`;
}
