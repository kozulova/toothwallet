import { toothName } from '@toothwallet/domain';
import { type DentalHistoryExportDto, PRODUCT } from '@toothwallet/shared';

import { COLORS, type Paragraph, PdfPage } from './pdf-page.js';
import {
  formatAmount,
  formatDate,
  formatPeriod,
  KIND_LABELS,
  localDay,
  plural,
  TYPE_LABELS,
} from './pdf-text.js';

type Visit = DentalHistoryExportDto['visits'][number];
type File = Visit['files'][number];

const TITLE = 'Dental history';
const LABEL_WIDTH = 90;
const MUTED = { color: COLORS.muted };

/** Prints an exported dental history. `name` replaces the name of the member. */
export async function renderDentalHistory(
  history: DentalHistoryExportDto,
  { name }: { name?: string | undefined } = {},
): Promise<Buffer> {
  const page = new PdfPage(TITLE);

  const { firstName, lastName } = history.member;
  printTitle(page, history, name || [firstName, lastName].filter(Boolean).join(' '));
  printVisits(page, history.visits);
  printTeeth(page, history.teeth);
  printExpenses(page, history);
  printClinics(page, history.visits);

  return page.finish((number, count) => [
    `${PRODUCT.name} · ${TITLE} · Exported ${formatDate(localDay(history.exportedAt))}\n` +
      'Personal records kept by the user. Not issued or checked by a clinic.',
    `Page ${number} of ${count}`,
  ]);
}

function printTitle(page: PdfPage, history: DentalHistoryExportDto, name: string): void {
  page.text(PRODUCT.name, { bold: true, color: COLORS.primary });
  page.space(4);
  page.text(TITLE, { size: 24, bold: true });
  page.text(name, { size: 13 });
  page.space(8);

  const contents = [
    plural(history.visits.length, 'visit', 'visits'),
    plural(history.teeth.length, 'treated tooth', 'treated teeth'),
  ];
  const facts: [string, string][] = [
    ['Export date', formatDate(localDay(history.exportedAt))],
    ['Period', formatPeriod(history.period)],
    ['Contents', contents.join(', ')],
  ];
  for (const [label, text] of facts) {
    page.entry(label, LABEL_WIDTH, [{ text }]);
    page.space(2);
  }
}

function printVisits(page: PdfPage, visits: readonly Visit[]): void {
  page.heading('Visits');
  if (visits.length === 0) page.text('No dental visits in this period.', MUTED);

  visits.forEach((visit, index) => {
    if (index > 0) page.space(16);
    page.entry(formatDate(visit.visitDate), LABEL_WIDTH, describeVisit(visit));
  });
}

function describeVisit({ clinic, dentist, treatments, notes, files }: Visit): Paragraph[] {
  const paragraphs: Paragraph[] = [
    { text: clinic?.name ?? 'No clinic recorded', style: clinic ? { bold: true } : MUTED },
  ];
  if (dentist) {
    paragraphs.push({
      text: [dentist.name, dentist.specialty].filter(Boolean).join(', '),
      style: MUTED,
    });
  }
  for (const { type, description, toothNumbers } of treatments) {
    paragraphs.push({
      text: [TYPE_LABELS[type], description].filter(Boolean).join(': '),
      gap: 6,
    });
    if (toothNumbers.length > 0) {
      const teeth = toothNumbers.map((number) => `${number} (${toothName(number)})`);
      paragraphs.push({
        text: `${toothNumbers.length === 1 ? 'Tooth' : 'Teeth'} ${teeth.join(', ')}`,
        style: { ...MUTED, size: 9 },
      });
    }
  }
  if (notes) paragraphs.push({ text: `Notes: ${notes}`, gap: 6 });
  if (files.length > 0) {
    paragraphs.push({ text: `Files: ${describeFiles(files)}`, style: { size: 9 }, gap: 6 });
  }
  return paragraphs;
}

const describeFiles = (files: readonly File[]) =>
  files.map(({ fileName, kind }) => `${fileName} (${KIND_LABELS[kind]})`).join(', ');

function printTeeth(page: PdfPage, teeth: DentalHistoryExportDto['teeth']): void {
  if (teeth.length === 0) return;
  page.heading('Treatments by tooth');
  page.text('Tooth numbers use FDI notation.', { ...MUTED, size: 9 });
  page.space(6);
  page.table(
    [
      { title: 'Tooth', width: 0.36 },
      { title: 'Date', width: 0.18 },
      { title: 'Treatment', width: 0.46 },
    ],
    teeth.flatMap(({ toothNumber, name, treatments }) =>
      treatments.map(({ visitDate, type, description }) => [
        `${toothNumber}, ${name}`,
        formatDate(visitDate),
        [TYPE_LABELS[type], description].filter(Boolean).join(': '),
      ]),
    ),
  );
}

/** One table and one total per currency. Amounts in different currencies are never added. */
function printExpenses(page: PdfPage, history: DentalHistoryExportDto): void {
  const { visits, otherExpenses, totalsByCurrency, period } = history;
  if (!otherExpenses || !totalsByCurrency) return;

  const expenses = [
    ...visits.flatMap((visit) =>
      (visit.expenses ?? []).map((expense) => ({ ...expense, clinic: visit.clinic, files: [] })),
    ),
    ...otherExpenses,
  ].sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));

  page.heading('Expenses');
  if (period.from || period.to) {
    page.text(
      'Expenses of a visit are listed with the visit, whenever they were paid. Payments for visits ' +
        'outside this period are not included.',
      { ...MUTED, size: 9 },
    );
    page.space(6);
  }
  if (expenses.length === 0) page.text('No expenses in this period.', MUTED);

  for (const { currency, total } of totalsByCurrency) {
    page.keepTogether(90);
    page.text(currency, { size: 12, bold: true });
    page.space(4);
    page.table(
      [
        { title: 'Paid on', width: 0.16 },
        { title: 'Expense', width: 0.34 },
        { title: 'Clinic', width: 0.26 },
        { title: `Amount (${currency})`, width: 0.24, align: 'right' },
      ],
      expenses
        .filter((expense) => expense.currency === currency)
        .map(({ paymentDate, category, description, files, clinic, amount }) => [
          formatDate(paymentDate),
          [TYPE_LABELS[category], description].filter(Boolean).join(': ') +
            (files.length > 0 ? `\nFiles: ${describeFiles(files)}` : ''),
          clinic?.name ?? '',
          formatAmount(amount),
        ]),
      ['Total', '', '', formatAmount(total)],
    );
    page.space(16);
  }
}

function printClinics(page: PdfPage, visits: readonly Visit[]): void {
  const clinics = [
    ...new Map(visits.flatMap(({ clinic }) => (clinic ? [[clinic.id, clinic] as const] : []))),
  ].map(([, clinic]) => clinic);
  if (clinics.length === 0) return;

  page.heading('Clinics');
  page.table(
    [
      { title: 'Name', width: 0.36 },
      { title: 'Address', width: 0.4 },
      { title: 'Phone', width: 0.24 },
    ],
    clinics
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ name, address, phone }) => [name, address ?? '', phone ?? '']),
  );
}
