/**
 * An invented family for the pictures on the landing page. Every number there is added up from this
 * one list, so the pictures can never contradict each other.
 */
export const PEOPLE = ['alex', 'sarah', 'emma', 'noah'] as const;
export type Person = (typeof PEOPLE)[number];

export const NAMES: Record<Person, string> = {
  alex: 'Alex',
  sarah: 'Sarah',
  emma: 'Emma',
  noah: 'Noah',
};

/** Whole class names, because Tailwind finds them by reading this file. */
export const COLORS: Record<Person, { soft: string; strong: string }> = {
  alex: { soft: 'bg-mint-soft', strong: 'bg-mint' },
  sarah: { soft: 'bg-lilac-soft', strong: 'bg-lilac' },
  emma: { soft: 'bg-peach-soft', strong: 'bg-peach' },
  noah: { soft: 'bg-sky-soft', strong: 'bg-sky' },
};

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface DemoTreatment {
  person: Person;
  name: string;
  cost: number;
  day: number;
  month: (typeof MONTHS)[number];
  clinic?: string;
  note?: string;
}

/** Newest first. */
export const TREATMENTS: readonly DemoTreatment[] = [
  {
    person: 'sarah',
    name: 'Dental cleaning',
    cost: 90,
    day: 12,
    month: 'Nov',
    clinic: 'Riverside Dental',
  },
  {
    person: 'alex',
    name: 'Filling',
    cost: 150,
    day: 3,
    month: 'Nov',
    clinic: 'Riverside Dental',
    note: 'Upper left. Receipt is attached.',
  },
  { person: 'emma', name: 'X-ray', cost: 45, day: 21, month: 'Oct', clinic: 'Little Smiles' },
  { person: 'noah', name: 'Check-up', cost: 60, day: 8, month: 'Oct', clinic: 'Little Smiles' },
  {
    person: 'emma',
    name: 'Check-up',
    cost: 60,
    day: 19,
    month: 'Aug',
    clinic: 'Little Smiles',
    note: 'First visit without tears!',
  },
  { person: 'sarah', name: 'Root canal', cost: 290, day: 24, month: 'Jun' },
  { person: 'alex', name: 'Check-up', cost: 60, day: 6, month: 'May', clinic: 'Riverside Dental' },
  { person: 'noah', name: 'Cleaning', cost: 70, day: 15, month: 'Apr', clinic: 'Little Smiles' },
  {
    person: 'alex',
    name: 'Crown',
    cost: 310,
    day: 14,
    month: 'Mar',
    clinic: 'Riverside Dental',
    note: 'Second visit, two weeks after the first.',
  },
  { person: 'emma', name: 'Filling', cost: 105, day: 9, month: 'Feb', clinic: 'Little Smiles' },
];

export const treatmentsOf = (person?: Person): readonly DemoTreatment[] =>
  person ? TREATMENTS.filter((treatment) => treatment.person === person) : TREATMENTS;

export const totalOf = (person?: Person): number =>
  treatmentsOf(person).reduce((sum, { cost }) => sum + cost, 0);

export const spentIn = (month: string, person: Person): number =>
  treatmentsOf(person)
    .filter((treatment) => treatment.month === month)
    .reduce((sum, { cost }) => sum + cost, 0);

export const HIGHEST_MONTH = Math.max(
  ...MONTHS.map((month) => PEOPLE.reduce((sum, person) => sum + spentIn(month, person), 0)),
);

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
export const usd = (amount: number): string => dollars.format(amount);
