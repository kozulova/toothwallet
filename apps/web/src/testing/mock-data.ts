import type {
  AttachmentDto,
  ClinicDto,
  DashboardDto,
  ExpenseDto,
  VisitDetailDto,
} from '@toothwallet/shared';

/** Invented records for component tests. The app itself never uses them. */
const timestamps = {
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

export const id = (digit: number): string => String(digit).repeat(24);

export const clinic: ClinicDto = {
  id: id(1),
  name: 'Sample Dental',
  address: '1 Example Street',
  phone: '+1 555 0100',
  notes: null,
  source: 'web',
  ...timestamps,
  visitCount: 2,
  expenseCount: 1,
  totalsByCurrency: [{ currency: 'USD', total: '400.00', count: 1 }],
};

export const expense: ExpenseDto = {
  id: id(3),
  paymentDate: '2026-12-01',
  amount: '400.00',
  currency: 'USD',
  category: 'crown',
  description: null,
  visit: { id: id(2), visitDate: '2026-12-01' },
  clinic: { id: clinic.id, name: clinic.name },
  attachmentCount: 0,
  source: 'web',
  ...timestamps,
};

export const visit: VisitDetailDto = {
  id: id(2),
  visitDate: '2026-12-01',
  clinic: { id: clinic.id, name: clinic.name, address: clinic.address, phone: clinic.phone },
  dentist: { name: 'Dr. Sample', specialty: null },
  treatments: [
    {
      id: id(4),
      type: 'crown',
      description: null,
      toothNumbers: [16],
      toothSystem: 'FDI',
    },
  ],
  notes: null,
  totalsByCurrency: [{ currency: 'USD', total: '400.00', count: 1 }],
  expenseCount: 1,
  attachmentCount: 0,
  source: 'web',
  ...timestamps,
  expenses: [expense],
  attachments: [],
};

export const file: AttachmentDto = {
  id: id(5),
  kind: 'receipt',
  visitId: visit.id,
  expenseId: null,
  fileName: 'receipt.pdf',
  mimeType: 'application/pdf',
  size: 178_000,
  createdAt: timestamps.createdAt,
};

export const emptyDashboard: DashboardDto = {
  visitCount: 0,
  clinicCount: 0,
  totalsByCurrency: [],
  recentVisits: [],
  recentExpenses: [],
  recentActivity: [],
  monthlySpending: { months: ['2026-11', '2026-12'], series: [] },
};

export const page = <T>(items: T[]) => ({
  items,
  page: 1,
  pageSize: 20,
  totalItems: items.length,
});
