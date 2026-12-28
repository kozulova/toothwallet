import { type Language, toothName } from '@toothwallet/domain';
import { type DentalHistoryExportDto, PRODUCT } from '@toothwallet/shared';

import { COLORS, type Paragraph, PdfPage } from './pdf-page.js';
import { localDay, type LocalizedPdfText, pdfText } from './pdf-text.js';

type Visit = DentalHistoryExportDto['visits'][number];
type File = Visit['files'][number];

const LABEL_WIDTH = 90;
const MUTED = { color: COLORS.muted };

/** Prints an exported dental history. `name` replaces the name of the member. */
export async function renderDentalHistory(
  history: DentalHistoryExportDto,
  { name, language = 'en' }: { name?: string | undefined; language?: Language } = {},
): Promise<Buffer> {
  const text = pdfText(language);
  const page = new PdfPage(text.title, language);

  const { firstName, lastName } = history.member;
  printTitle(page, text, history, name || [firstName, lastName].filter(Boolean).join(' '));
  printVisits(page, text, history.visits, language);
  printTeeth(page, text, history.teeth, language);
  printExpenses(page, text, history);
  printClinics(page, text, history.visits);

  return page.finish((number, count) => [
    `${PRODUCT.name} · ${text.title} · ${text.exported(text.formatDate(localDay(history.exportedAt)))}\n${text.disclaimer}`,
    text.page(number, count),
  ]);
}

function printTitle(
  page: PdfPage,
  text: LocalizedPdfText,
  history: DentalHistoryExportDto,
  name: string,
): void {
  page.text(PRODUCT.name, { bold: true, color: COLORS.primary });
  page.space(4);
  page.text(text.title, { size: 24, bold: true });
  page.text(name, { size: 13 });
  page.space(8);

  const contents = [
    text.count(history.visits.length, text.visits),
    text.count(history.teeth.length, text.treatedTeeth),
  ];
  const facts: [string, string][] = [
    [text.exportDate, text.formatDate(localDay(history.exportedAt))],
    [text.period, text.formatPeriod(history.period)],
    [text.contents, contents.join(', ')],
  ];
  for (const [label, value] of facts) {
    page.entry(label, LABEL_WIDTH, [{ text: value }]);
    page.space(2);
  }
}

function printVisits(
  page: PdfPage,
  text: LocalizedPdfText,
  visits: readonly Visit[],
  language: Language,
): void {
  page.heading(text.visitsTitle);
  if (visits.length === 0) page.text(text.noVisits, MUTED);

  visits.forEach((visit, index) => {
    if (index > 0) page.space(16);
    page.entry(text.formatDate(visit.visitDate), LABEL_WIDTH, describeVisit(visit, text, language));
  });
}

function describeVisit(
  { clinic, dentist, treatments, notes, files }: Visit,
  labels: LocalizedPdfText,
  language: Language,
): Paragraph[] {
  const paragraphs: Paragraph[] = [
    { text: clinic?.name ?? labels.noClinic, style: clinic ? { bold: true } : MUTED },
  ];
  if (dentist) {
    paragraphs.push({
      text: [dentist.name, dentist.specialty].filter(Boolean).join(', '),
      style: MUTED,
    });
  }
  for (const { type, description, toothNumbers } of treatments) {
    paragraphs.push({
      text: [labels.types[type], description].filter(Boolean).join(': '),
      gap: 6,
    });
    if (toothNumbers.length > 0) {
      const teeth = toothNumbers.map((number) => `${number} (${toothName(number, language)})`);
      paragraphs.push({
        text: `${toothNumbers.length === 1 ? labels.tooth : labels.teeth} ${teeth.join(', ')}`,
        style: { ...MUTED, size: 9 },
      });
    }
  }
  if (notes) paragraphs.push({ text: `${labels.notes}: ${notes}`, gap: 6 });
  if (files.length > 0) {
    paragraphs.push({
      text: `${labels.files}: ${describeFiles(files, labels)}`,
      style: { size: 9 },
      gap: 6,
    });
  }
  return paragraphs;
}

const describeFiles = (files: readonly File[], { kinds }: LocalizedPdfText) =>
  files.map(({ fileName, kind }) => `${fileName} (${kinds[kind]})`).join(', ');

function printTeeth(
  page: PdfPage,
  text: LocalizedPdfText,
  teeth: DentalHistoryExportDto['teeth'],
  language: Language,
): void {
  if (teeth.length === 0) return;
  page.heading(text.byTooth);
  page.text(text.toothNumbers, { ...MUTED, size: 9 });
  page.space(6);
  page.table(
    [
      { title: text.tooth, width: 0.36 },
      { title: text.date, width: 0.18 },
      { title: text.treatment, width: 0.46 },
    ],
    teeth.flatMap(({ toothNumber, treatments }) =>
      treatments.map(({ visitDate, type, description }) => [
        `${toothNumber}, ${toothName(toothNumber, language)}`,
        text.formatDate(visitDate),
        [text.types[type], description].filter(Boolean).join(': '),
      ]),
    ),
  );
}

/** One table and one total per currency. Amounts in different currencies are never added. */
function printExpenses(
  page: PdfPage,
  text: LocalizedPdfText,
  history: DentalHistoryExportDto,
): void {
  const { visits, otherExpenses, totalsByCurrency, period } = history;
  if (!otherExpenses || !totalsByCurrency) return;

  const expenses = [
    ...visits.flatMap((visit) =>
      (visit.expenses ?? []).map((expense) => ({ ...expense, clinic: visit.clinic, files: [] })),
    ),
    ...otherExpenses,
  ].sort((a, b) => a.paymentDate.localeCompare(b.paymentDate));

  page.heading(text.expenses);
  if (period.from || period.to) {
    page.text(text.expensesOfVisits, { ...MUTED, size: 9 });
    page.space(6);
  }
  if (expenses.length === 0) page.text(text.noExpenses, MUTED);

  for (const { currency, total } of totalsByCurrency) {
    page.keepTogether(90);
    page.text(currency, { size: 12, bold: true });
    page.space(4);
    page.table(
      [
        { title: text.paidOn, width: 0.16 },
        { title: text.expense, width: 0.34 },
        { title: text.clinic, width: 0.26 },
        { title: `${text.amount} (${currency})`, width: 0.24, align: 'right' },
      ],
      expenses
        .filter((expense) => expense.currency === currency)
        .map(({ paymentDate, category, description, files, clinic, amount }) => [
          text.formatDate(paymentDate),
          [text.types[category], description].filter(Boolean).join(': ') +
            (files.length > 0 ? `\n${text.files}: ${describeFiles(files, text)}` : ''),
          clinic?.name ?? '',
          text.formatAmount(amount),
        ]),
      [text.total, '', '', text.formatAmount(total)],
    );
    page.space(16);
  }
}

function printClinics(page: PdfPage, text: LocalizedPdfText, visits: readonly Visit[]): void {
  const clinics = [
    ...new Map(visits.flatMap(({ clinic }) => (clinic ? [[clinic.id, clinic] as const] : []))),
  ].map(([, clinic]) => clinic);
  if (clinics.length === 0) return;

  page.heading(text.clinics);
  page.table(
    [
      { title: text.name, width: 0.36 },
      { title: text.address, width: 0.4 },
      { title: text.phone, width: 0.24 },
    ],
    clinics
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ name, address, phone }) => [name, address ?? '', phone ?? '']),
  );
}
