import type {
  AttachmentDto,
  AuthSessionDto,
  ClinicDto,
  FamilyDto,
  FamilyMemberDto,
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

export const authSession: AuthSessionDto = {
  accessToken: 'token-1',
  user: {
    id: id(9),
    email: 'ann@example.com',
    name: 'Ann Example',
    avatarUrl: null,
  },
};

const person = { lastName: 'Example', dateOfBirth: null, archivedAt: null };
export const owner: FamilyMemberDto = {
  ...person,
  id: id(6),
  firstName: 'Ann',
  relationship: 'self',
};
export const child: FamilyMemberDto = {
  ...person,
  id: id(7),
  firstName: 'Tom',
  relationship: 'child',
  dateOfBirth: '2018-03-05',
};
export const reference = ({ id, firstName, lastName, archivedAt }: FamilyMemberDto) => ({
  id,
  firstName,
  lastName,
  isArchived: archivedAt !== null,
});

export const family: FamilyDto = { id: id(8), name: 'Example', members: [owner, child] };

/** The default in tests: nobody else, so the app mentions no members. */
export const alone: FamilyDto = { ...family, members: [owner] };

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
  member: reference(owner),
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
  member: reference(owner),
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
  member: reference(owner),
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
  byMember: [],
  currentYear: { year: 2026, totalsByCurrency: [] },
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
