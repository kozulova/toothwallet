import { formatShortMonth } from '@/lib/format';
import { currentLanguage } from '@/lib/settings';

/**
 * An invented family for the pictures on the landing page. Every number there is added up from this
 * one list, so the pictures can never contradict each other.
 */
export const PEOPLE = ['alex', 'sarah', 'emma', 'noah'] as const;
export type Person = (typeof PEOPLE)[number];

/** Whole class names, because Tailwind finds them by reading this file. */
export const COLORS: Record<Person, { soft: string; strong: string }> = {
  alex: { soft: 'bg-mint-soft', strong: 'bg-mint' },
  sarah: { soft: 'bg-lilac-soft', strong: 'bg-lilac' },
  emma: { soft: 'bg-peach-soft', strong: 'bg-peach' },
  noah: { soft: 'bg-sky-soft', strong: 'bg-sky' },
};

/** 1 to 12 */
export const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

/** Names, clinics and notes are keys of the texts in `landing.demo`. */
export interface DemoTreatment {
  person: Person;
  name: 'dentalCleaning' | 'filling' | 'xray' | 'checkup' | 'rootCanal' | 'cleaning' | 'crown';
  /** In US dollars */
  cost: number;
  day: number;
  month: number;
  clinic?: 'adults' | 'children';
  note?: 'filling' | 'checkup' | 'crown';
}

/** Newest first. */
export const TREATMENTS: readonly DemoTreatment[] = [
  { person: 'sarah', name: 'dentalCleaning', cost: 90, day: 12, month: 11, clinic: 'adults' },
  {
    person: 'alex',
    name: 'filling',
    cost: 150,
    day: 3,
    month: 11,
    clinic: 'adults',
    note: 'filling',
  },
  { person: 'emma', name: 'xray', cost: 45, day: 21, month: 10, clinic: 'children' },
  { person: 'noah', name: 'checkup', cost: 60, day: 8, month: 10, clinic: 'children' },
  {
    person: 'emma',
    name: 'checkup',
    cost: 60,
    day: 19,
    month: 8,
    clinic: 'children',
    note: 'checkup',
  },
  { person: 'sarah', name: 'rootCanal', cost: 290, day: 24, month: 6 },
  { person: 'alex', name: 'checkup', cost: 60, day: 6, month: 5, clinic: 'adults' },
  { person: 'noah', name: 'cleaning', cost: 70, day: 15, month: 4, clinic: 'children' },
  { person: 'alex', name: 'crown', cost: 310, day: 14, month: 3, clinic: 'adults', note: 'crown' },
  { person: 'emma', name: 'filling', cost: 105, day: 9, month: 2, clinic: 'children' },
];

export const treatmentsOf = (person?: Person): readonly DemoTreatment[] =>
  person ? TREATMENTS.filter((treatment) => treatment.person === person) : TREATMENTS;

export const totalOf = (person?: Person): number =>
  treatmentsOf(person).reduce((sum, { cost }) => sum + cost, 0);

export const spentIn = (month: number, person: Person): number =>
  treatmentsOf(person)
    .filter((treatment) => treatment.month === month)
    .reduce((sum, { cost }) => sum + cost, 0);

export const HIGHEST_MONTH = Math.max(
  ...MONTHS.map((month) => PEOPLE.reduce((sum, person) => sum + spentIn(month, person), 0)),
);

/** Readers in Ukraine see hryvnias, in amounts that are usual there. Not an exchange rate. */
const HRYVNIAS_PER_DOLLAR = 20;

/** An amount of the example, in the currency that suits the language. */
export function price(dollars: number): string {
  const isUkrainian = currentLanguage() === 'uk';
  return new Intl.NumberFormat(isUkrainian ? 'uk' : 'en-US', {
    style: 'currency',
    currency: isUkrainian ? 'UAH' : 'USD',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(isUkrainian ? dollars * HRYVNIAS_PER_DOLLAR : dollars);
}

export const monthName = (month: number): string =>
  formatShortMonth(`2026-${String(month).padStart(2, '0')}`);
