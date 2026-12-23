import type {
  AgentAuditLog,
  AgentDraft,
  Attachment,
  AttachmentKind,
  Clinic,
  DentalVisit,
  Dentist,
  DraftResult,
  Expense,
  ExpenseCategory,
  RecordSource,
  TreatmentType,
} from '@toothwallet/domain';

/**
 * Storage for each kind of record. Implemented by packages/database.
 *
 * Every method takes the owner and never returns or changes another owner's records. An unknown or
 * malformed ID behaves like a missing record. Invalid data throws a DomainError.
 */

export interface PageRequest {
  page: number;
  pageSize: number;
}

export type SortOrder = 'newest' | 'oldest';

export interface Page<T> {
  items: T[];
  totalItems: number;
}

export interface DateRange {
  /** First day included. */
  from?: string | undefined;
  /** Last day included. */
  to?: string | undefined;
}

export interface CurrencyTotal {
  currency: string;
  total: string;
  count: number;
}

// Clinics

export interface ClinicFields {
  name: string;
  address?: string | null | undefined;
  phone?: string | null | undefined;
  notes?: string | null | undefined;
}

export interface ClinicFilter {
  /** Part of the name, in any letter case. */
  search?: string | undefined;
}

export interface ClinicRepository {
  create(ownerId: string, fields: ClinicFields & { source: RecordSource }): Promise<Clinic>;
  findById(ownerId: string, id: string): Promise<Clinic | null>;
  findByIds(ownerId: string, ids: readonly string[]): Promise<Clinic[]>;
  /** Sorted by name. */
  list(ownerId: string, filter: ClinicFilter, page: PageRequest): Promise<Page<Clinic>>;
  update(ownerId: string, id: string, changes: Partial<ClinicFields>): Promise<Clinic | null>;
  delete(ownerId: string, id: string): Promise<boolean>;
}

// Visits

export interface TreatmentFields {
  /** The ID of an existing treatment, to keep it when a visit is edited. */
  id?: string | undefined;
  type: TreatmentType;
  description?: string | null | undefined;
  toothNumbers?: number[] | undefined;
}

export interface VisitFields {
  visitDate: string;
  clinicId?: string | null | undefined;
  dentist?: { name: string; specialty?: string | null | undefined } | null | undefined;
  treatments?: TreatmentFields[] | undefined;
  notes?: string | null | undefined;
}

export interface VisitFilter extends DateRange {
  clinicId?: string | undefined;
  /** With both a type and a tooth, one treatment must match both. */
  treatmentType?: TreatmentType | undefined;
  toothNumber?: number | undefined;
}

export interface DentistUsage extends Dentist {
  visitCount: number;
}

export interface ToothUsage {
  toothNumber: number;
  treatmentCount: number;
  lastTreatedOn: string;
}

export interface VisitRepository {
  create(ownerId: string, fields: VisitFields & { source: RecordSource }): Promise<DentalVisit>;
  findById(ownerId: string, id: string): Promise<DentalVisit | null>;
  findByIds(ownerId: string, ids: readonly string[]): Promise<DentalVisit[]>;
  /** Newest visit first, unless `sort` says otherwise. */
  list(
    ownerId: string,
    filter: VisitFilter,
    page: PageRequest,
    sort?: SortOrder,
  ): Promise<Page<DentalVisit>>;
  /** Number of visits per clinic ID, for these clinics. */
  countByClinic(ownerId: string, clinicIds: readonly string[]): Promise<Map<string, number>>;
  /** Dentist names already used, most used first, with their latest specialty. */
  dentists(ownerId: string, search: string | undefined, limit: number): Promise<DentistUsage[]>;
  /** Every tooth with at least one treatment, sorted by number. */
  toothUsage(ownerId: string): Promise<ToothUsage[]>;
  /** Replaces `treatments` as a whole when it is given. */
  update(ownerId: string, id: string, changes: Partial<VisitFields>): Promise<DentalVisit | null>;
  delete(ownerId: string, id: string): Promise<boolean>;
}

// Expenses

export interface ExpenseFields {
  visitId?: string | null | undefined;
  clinicId?: string | null | undefined;
  paymentDate: string;
  amount: string;
  currency: string;
  category: ExpenseCategory;
  description?: string | null | undefined;
}

export interface ExpenseFilter extends DateRange {
  /** Only these expenses. */
  ids?: readonly string[] | undefined;
  currency?: string | undefined;
  category?: ExpenseCategory | undefined;
  /** Matches expenses of this clinic, directly or through their visit. */
  clinicId?: string | undefined;
  visitId?: string | undefined;
  linkedToVisit?: boolean | undefined;
}

export interface ExpenseRepository {
  create(ownerId: string, fields: ExpenseFields & { source: RecordSource }): Promise<Expense>;
  findById(ownerId: string, id: string): Promise<Expense | null>;
  /** Newest payment first, unless `sort` says otherwise. */
  list(
    ownerId: string,
    filter: ExpenseFilter,
    page: PageRequest,
    sort?: SortOrder,
  ): Promise<Page<Expense>>;
  /** All expenses of these visits, oldest payment first. */
  listByVisits(ownerId: string, visitIds: readonly string[]): Promise<Expense[]>;
  /** One exact total per currency, sorted by currency code. Currencies are never combined. */
  totalsByCurrency(ownerId: string, filter: ExpenseFilter): Promise<CurrencyTotal[]>;
  totalsByCategory(
    ownerId: string,
    filter: ExpenseFilter,
  ): Promise<(CurrencyTotal & { category: ExpenseCategory })[]>;
  /** `month` is "YYYY-MM". Months without expenses are left out. */
  totalsByMonth(
    ownerId: string,
    filter: ExpenseFilter,
  ): Promise<(CurrencyTotal & { month: string })[]>;
  totalsByVisit(
    ownerId: string,
    visitIds: readonly string[],
  ): Promise<(CurrencyTotal & { visitId: string })[]>;
  /** Includes expenses that belong to a clinic through their visit. */
  totalsByClinic(
    ownerId: string,
    clinicIds: readonly string[],
  ): Promise<(CurrencyTotal & { clinicId: string })[]>;
  update(ownerId: string, id: string, changes: Partial<ExpenseFields>): Promise<Expense | null>;
  /** Unlinks the expenses of a visit and gives them the visit's clinic instead. */
  detachFromVisit(ownerId: string, visitId: string, clinicId: string | null): Promise<void>;
  delete(ownerId: string, id: string): Promise<boolean>;
}

// Attachments

export type NewAttachment = Omit<Attachment, 'id' | 'ownerId' | 'createdAt'>;

export interface AttachmentFilter {
  kind?: AttachmentKind | undefined;
  visitId?: string | undefined;
  expenseId?: string | undefined;
  /** Whether the file is linked to a visit or an expense. */
  linked?: boolean | undefined;
}

export interface AttachmentRepository {
  create(ownerId: string, attachment: NewAttachment): Promise<Attachment>;
  findById(ownerId: string, id: string): Promise<Attachment | null>;
  /** Newest first. */
  list(ownerId: string, filter: AttachmentFilter, page: PageRequest): Promise<Page<Attachment>>;
  /** The keys of all stored files that have a record. */
  listStorageKeys(ownerId: string): Promise<string[]>;
  /** All files linked to one of these visits or expenses, newest first. */
  listByLinks(
    ownerId: string,
    links: { visitIds?: readonly string[]; expenseIds?: readonly string[] },
  ): Promise<Attachment[]>;
  update(
    ownerId: string,
    id: string,
    changes: Partial<Pick<Attachment, 'kind' | 'visitId' | 'expenseId'>>,
  ): Promise<Attachment | null>;
  detachFromVisit(ownerId: string, visitId: string): Promise<void>;
  detachFromExpense(ownerId: string, expenseId: string): Promise<void>;
  delete(ownerId: string, id: string): Promise<boolean>;
}

// AI agents

export type NewAgentDraft = Pick<
  AgentDraft,
  'operationType' | 'payload' | 'missingFields' | 'expiresAt'
> & { agentConnectionId?: string | null };

export interface AgentDraftRepository {
  create(ownerId: string, draft: NewAgentDraft): Promise<AgentDraft>;
  findById(ownerId: string, id: string): Promise<AgentDraft | null>;
  /**
   * Moves a draft from pending to confirmed in one step. Returns null if it is no longer pending,
   * has expired at `now` or has missing fields, so two simultaneous calls cannot both succeed.
   */
  confirm(ownerId: string, id: string, now: Date, keepUntil: Date): Promise<AgentDraft | null>;
  /** Stores what the confirmation created, so that repeating it can return the same answer. */
  setResult(ownerId: string, id: string, result: DraftResult): Promise<void>;
  /** Moves a draft from pending to cancelled. Returns null if it is no longer pending. */
  cancel(ownerId: string, id: string, keepUntil: Date): Promise<AgentDraft | null>;
}

/** Entries can only be added. */
export interface AgentAuditLogRepository {
  append(ownerId: string, entry: Omit<AgentAuditLog, 'id' | 'ownerId'>): Promise<void>;
}

export interface Repositories {
  clinics: ClinicRepository;
  visits: VisitRepository;
  expenses: ExpenseRepository;
  attachments: AttachmentRepository;
  agentDrafts: AgentDraftRepository;
  agentAuditLogs: AgentAuditLogRepository;
}
