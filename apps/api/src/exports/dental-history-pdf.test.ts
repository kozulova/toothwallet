import type { DentalHistoryExportDto } from '@toothwallet/shared';
import { extractText, getDocumentProxy } from 'unpdf';
import { describe, expect, it } from 'vitest';

import { renderDentalHistory } from './dental-history-pdf.js';
import { pdfText } from './pdf-text.js';

const clinic = {
  id: 'a'.repeat(24),
  name: 'Praxis Größe',
  address: '12 Main Street\nSpringfield',
  phone: '+1 555 0100',
};
const visit: DentalHistoryExportDto['visits'][number] = {
  visitDate: '2026-06-30',
  clinic,
  dentist: { name: 'Dr. Sample', specialty: 'Surgery' },
  treatments: [
    {
      id: 'b'.repeat(24),
      type: 'root_canal',
      description: 'Two canals',
      toothNumbers: [16],
      toothSystem: 'FDI',
    },
  ],
  notes: null,
  expenses: [
    {
      paymentDate: '2026-07-02',
      amount: '1200.50',
      currency: 'EUR',
      category: 'root_canal',
      description: 'Final payment',
    },
  ],
  files: [{ fileName: 'scan.png', kind: 'xray' }],
};
const history: DentalHistoryExportDto = {
  product: 'Toothwallet',
  member: { firstName: 'Ann', lastName: 'Novak' },
  exportedAt: '2026-12-23T12:00:00.000Z',
  period: { from: '2026-01-01', to: null },
  visits: [visit],
  teeth: [
    {
      toothNumber: 16,
      name: 'upper right first molar',
      treatments: [{ visitDate: '2026-06-30', type: 'root_canal', description: 'Two canals' }],
    },
  ],
  otherExpenses: [
    {
      paymentDate: '2026-05-01',
      amount: '5500',
      currency: 'JPY',
      category: 'medication',
      description: null,
      clinic: null,
      files: [{ fileName: 'receipt.pdf', kind: 'receipt' }],
    },
  ],
  totalsByCurrency: [
    { currency: 'EUR', total: '1200.50', count: 1 },
    { currency: 'JPY', total: '5500', count: 1 },
  ],
};

async function read(pdf: Buffer) {
  const { text, totalPages } = await extractText(await getDocumentProxy(new Uint8Array(pdf)));
  return { pages: totalPages, texts: text, text: text.join(' ').replace(/\s+/g, ' ') };
}

describe('renderDentalHistory', () => {
  it('PDF-2: prints dates, visits, treatments, teeth, clinics and file names', async () => {
    const { text } = await read(await renderDentalHistory(history, { name: 'Zoë Śliwa' }));

    for (const part of [
      'Payments for visits outside this period are not included.',
      'Export date 23 Dec 2026',
      'From 1 Jan 2026',
      'Zoë Śliwa',
      '30 Jun 2026 Praxis Größe Dr. Sample, Surgery',
      'Root canal: Two canals Tooth 16 (upper right first molar)',
      'scan.png (X-ray)',
      'receipt.pdf (Receipt)',
      '16, upper right first molar 30 Jun 2026',
      '12 Main Street Springfield +1 555 0100',
      'Page 1 of',
    ]) {
      expect(text).toContain(part);
    }
  });

  it('PDF-3: gives every currency its own table and total', async () => {
    const { text } = await read(await renderDentalHistory(history));

    const [, eur = '', jpy = ''] = text.split(/Amount \((?:EUR|JPY)\)/);
    expect(eur).toContain('Root canal: Final payment Praxis Größe 1,200.50 Total 1,200.50');
    expect(eur).not.toContain('5,500');
    expect(jpy).toContain('Medication Files: receipt.pdf (Receipt) 5,500 Total 5,500');
    expect(text).not.toContain('6,700');
  });

  it('prints everything in Ukrainian', async () => {
    const { text } = await read(await renderDentalHistory(history, { language: 'uk' }));

    for (const part of [
      'Стоматологічна історія',
      'Створено 23 груд. 2026',
      'Від 1 січ. 2026',
      '1 візит, 1 лікований зуб',
      'Лікування каналів: Two canals Зуб 16 (верхній правий перший моляр)',
      'receipt.pdf (Квитанція)',
      'Разом 1 200,50',
      'Сторінка 1 з',
    ]) {
      expect(text).toContain(part);
    }
    // Only what the user typed, currency codes and the product stay in Latin letters.
    expect(text).not.toMatch(/Visit|Expense|Tooth |Clinic|Amount|Total|Page|Export|Notes|Files/);
  });

  it('uses the right Ukrainian word for every number', () => {
    const { count, visits } = pdfText('uk');
    expect([1, 2, 5, 11, 21, 22, 25].map((number) => count(number, visits))).toEqual([
      '1 візит',
      '2 візити',
      '5 візитів',
      '11 візитів',
      '21 візит',
      '22 візити',
      '25 візитів',
    ]);
  });

  it('PDF-3: leaves out expenses and notes that were not requested', async () => {
    const { text } = await read(
      await renderDentalHistory({
        ...history,
        visits: [{ ...visit, expenses: null }],
        otherExpenses: null,
        totalsByCurrency: null,
      }),
    );

    expect(text).not.toMatch(/Expenses|Notes|1,200/);
  });

  it('says so when there is nothing to print', async () => {
    const { text, pages } = await read(
      await renderDentalHistory({
        ...history,
        visits: [],
        teeth: [],
        otherExpenses: [],
        totalsByCurrency: [],
      }),
    );

    expect(pages).toBe(1);
    expect(text).toContain('No dental visits in this period.');
    expect(text).toContain('No expenses in this period.');
  });

  it('continues long content on numbered pages', async () => {
    const { pages, texts } = await read(
      await renderDentalHistory({
        ...history,
        visits: Array.from({ length: 40 }, (_, index) => ({
          ...visit,
          notes: index === 3 ? 'Long note. '.repeat(450) : 'Short',
        })),
      }),
    );

    expect(pages).toBeGreaterThan(5);
    expect(texts.every((text, index) => text.includes(`Page ${index + 1} of ${pages}`))).toBe(true);
  });
});

describe('formatAmount', () => {
  it('groups digits without losing any', () => {
    expect(['7', '1200.5', '999999999999.999'].map(pdfText('en').formatAmount)).toEqual([
      '7',
      '1,200.5',
      '999,999,999,999.999',
    ]);
  });
});
