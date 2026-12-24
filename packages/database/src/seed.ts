import type { ExpenseFields, Repositories, VisitFields } from '@toothwallet/application';

const SOURCE = { source: 'web' } as const;

/** The calendar date a number of days before `today`. */
function daysBefore(today: Date, days: number): string {
  const date = new Date(today);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

type SeedExpense = Omit<ExpenseFields, 'familyMemberId' | 'paymentDate' | 'visitId'>;

/**
 * Creates invented sample data: three clinics, eight visits and expenses in three currencies,
 * including one without decimals. Dates are relative to `today`, so charts always have content.
 */
export async function seedSampleData(
  repositories: Repositories,
  { familyId, familyMemberId }: { familyId: string; familyMemberId: string },
  today: Date,
): Promise<{ clinics: number; visits: number; expenses: number }> {
  const { clinics, visits, expenses } = repositories;

  const brightside = await clinics.create(familyId, {
    name: 'Brightside Dental (sample)',
    address: '12 Example Street\nSpringfield',
    phone: '+1 555 0100',
    notes: 'Parking behind the building',
    ...SOURCE,
  });
  const linden = await clinics.create(familyId, {
    name: 'Praxis Lindenhof (sample)',
    address: 'Musterweg 4\nMusterstadt',
    ...SOURCE,
  });
  const sakura = await clinics.create(familyId, { name: 'Sakura Dental (sample)', ...SOURCE });

  const sampleVisits: (Omit<VisitFields, 'familyMemberId' | 'visitDate'> & {
    daysAgo: number;
    costs: SeedExpense[];
  })[] = [
    {
      daysAgo: 12,
      clinicId: brightside.id,
      dentist: { name: 'Dr. Avery Sample', specialty: 'Prosthodontics' },
      treatments: [{ type: 'crown', description: 'Ceramic crown', toothNumbers: [16] }],
      notes: 'Avoid hard food for a day',
      costs: [
        { amount: '850.00', currency: 'USD', category: 'crown', description: 'Final payment' },
        { amount: '45.50', currency: 'USD', category: 'diagnostics', description: 'X-ray' },
      ],
    },
    {
      daysAgo: 47,
      clinicId: brightside.id,
      dentist: { name: 'Dr. Avery Sample' },
      treatments: [
        { type: 'root_canal', toothNumbers: [16] },
        { type: 'diagnostics', description: 'X-ray', toothNumbers: [16, 17] },
      ],
      costs: [{ amount: '620.00', currency: 'USD', category: 'root_canal' }],
    },
    {
      daysAgo: 95,
      clinicId: linden.id,
      dentist: { name: 'Dr. Robin Muster' },
      treatments: [{ type: 'cleaning' }, { type: 'filling', toothNumbers: [36, 37] }],
      costs: [
        { amount: '89.90', currency: 'EUR', category: 'cleaning' },
        { amount: '140.10', currency: 'EUR', category: 'filling' },
      ],
    },
    {
      daysAgo: 160,
      clinicId: sakura.id,
      treatments: [{ type: 'consultation' }],
      notes: 'Visit while travelling',
      costs: [{ amount: '5500', currency: 'JPY', category: 'consultation' }],
    },
    {
      daysAgo: 230,
      clinicId: brightside.id,
      dentist: { name: 'Dr. Avery Sample' },
      treatments: [{ type: 'cleaning' }],
      costs: [{ amount: '120.00', currency: 'USD', category: 'cleaning' }],
    },
    {
      daysAgo: 310,
      clinicId: linden.id,
      dentist: { name: 'Dr. Robin Muster' },
      treatments: [{ type: 'extraction', toothNumbers: [48] }],
      costs: [{ amount: '95.00', currency: 'EUR', category: 'extraction' }],
    },
    {
      daysAgo: 700,
      clinicId: linden.id,
      treatments: [{ type: 'other', description: 'Night guard fitted' }],
      costs: [{ amount: '210.00', currency: 'EUR', category: 'other', description: 'Night guard' }],
    },
    // An old visit of which little is remembered.
    { daysAgo: 1_900, treatments: [{ type: 'filling' }], costs: [] },
  ];

  let expenseCount = 0;
  for (const { daysAgo, costs, ...visit } of sampleVisits) {
    const date = daysBefore(today, daysAgo);
    const { id: visitId } = await visits.create(familyId, {
      ...visit,
      familyMemberId,
      visitDate: date,
      ...SOURCE,
    });
    for (const cost of costs) {
      await expenses.create(familyId, {
        ...cost,
        familyMemberId,
        visitId,
        paymentDate: date,
        ...SOURCE,
      });
      expenseCount += 1;
    }
  }

  const unlinkedExpenses: (SeedExpense & { paymentDate: string })[] = [
    {
      paymentDate: daysBefore(today, 11),
      amount: '14.25',
      currency: 'USD',
      category: 'medication',
      description: 'Pain relief',
    },
    {
      paymentDate: daysBefore(today, 60),
      amount: '30.00',
      currency: 'EUR',
      category: 'other',
      clinicId: linden.id,
      description: 'Missed appointment fee',
    },
  ];
  for (const expense of unlinkedExpenses) {
    await expenses.create(familyId, { ...expense, familyMemberId, ...SOURCE });
    expenseCount += 1;
  }

  return { clinics: 3, visits: sampleVisits.length, expenses: expenseCount };
}
