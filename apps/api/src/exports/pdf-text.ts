import {
  type AttachmentKind,
  type ExpenseCategory,
  localDate,
  type TreatmentType,
} from '@toothwallet/domain';

/** English text of the PDF. The web app keeps its own texts in i18n/en.json. */
export const TYPE_LABELS: Record<TreatmentType | ExpenseCategory, string> = {
  consultation: 'Consultation',
  diagnostics: 'Diagnostics',
  cleaning: 'Cleaning',
  filling: 'Filling',
  root_canal: 'Root canal',
  extraction: 'Extraction',
  crown: 'Crown',
  implant: 'Implant',
  orthodontics: 'Orthodontics',
  surgery: 'Surgery',
  medication: 'Medication',
  other: 'Other',
};

export const KIND_LABELS: Record<AttachmentKind, string> = {
  xray: 'X-ray',
  receipt: 'Receipt',
  treatment_plan: 'Treatment plan',
  photo: 'Photo',
  other: 'Other',
};

const shortMonth = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

/** "1 Dec 2026" for "2026-12-01", in every time zone. */
export function formatDate(date: string): string {
  const [year, , day] = date.split('-');
  return `${Number(day)} ${shortMonth.format(new Date(date))} ${year}`;
}

/** The calendar date of a moment on this computer: "2026-12-01". */
export const localDay = (timestamp: string): string => localDate(new Date(timestamp));

export function formatPeriod({ from, to }: { from: string | null; to: string | null }): string {
  if (from && to) return `${formatDate(from)} – ${formatDate(to)}`;
  if (from) return `From ${formatDate(from)}`;
  if (to) return `Until ${formatDate(to)}`;
  return 'All dates';
}

/** "1,200.50" for "1200.50". Works on the text only, so every digit stays exact. */
export function formatAmount(amount: string): string {
  const [integer = '', fraction] = amount.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+$)/g, ',');
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

export const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;
