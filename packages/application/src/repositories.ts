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
  Family,
  FamilyMember,
  Identity,
  RecordSource,
  Relationship,
  Session,
  TreatmentType,
  User,
} from '@toothwallet/domain';

/**
 * Storage for each kind of record. Implemented by packages/database.
 *
 * Except for users, sessions and families, every method takes the family and never returns or
 * changes the records of another one. An unknown or malformed ID behaves like a missing record.
 * Invalid data throws a DomainError.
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
  create(familyId: string, fields: ClinicFields & { source: RecordSource }): Promise<Clinic>;
  findById(familyId: string, id: string): Promise<Clinic | null>;
  findByIds(familyId: string, ids: readonly string[]): Promise<Clinic[]>;
  /** Sorted by name. */
  list(familyId: string, filter: ClinicFilter, page: PageRequest): Promise<Page<Clinic>>;
  update(familyId: string, id: string, changes: Partial<ClinicFields>): Promise<Clinic | null>;
  delete(familyId: string, id: string): Promise<boolean>;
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
  familyMemberId: string;
  visitDate: string;
  clinicId?: string | null | undefined;
  dentist?: { name: string; specialty?: string | null | undefined } | null | undefined;
  treatments?: TreatmentFields[] | undefined;
  notes?: string | null | undefined;
}

export interface VisitFilter extends DateRange {
  memberId?: string | undefined;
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
  create(familyId: string, fields: VisitFields & { source: RecordSource }): Promise<DentalVisit>;
  findById(familyId: string, id: string): Promise<DentalVisit | null>;
  findByIds(familyId: string, ids: readonly string[]): Promise<DentalVisit[]>;
  /** Newest visit first, unless `sort` says otherwise. */
  list(
    familyId: string,
    filter: VisitFilter,
    page: PageRequest,
    sort?: SortOrder,
  ): Promise<Page<DentalVisit>>;
  /** Number of visits per clinic ID, for these clinics. */
  countByClinic(familyId: string, clinicIds: readonly string[]): Promise<Map<string, number>>;
  /** Dentist names already used, most used first, with their latest specialty. */
  dentists(familyId: string, search: string | undefined, limit: number): Promise<DentistUsage[]>;
  /** Every tooth of one person with at least one treatment, sorted by number. */
  toothUsage(familyId: string, memberId: string): Promise<ToothUsage[]>;
  /** Replaces `treatments` as a whole when it is given. */
  update(familyId: string, id: string, changes: Partial<VisitFields>): Promise<DentalVisit | null>;
  delete(familyId: string, id: string): Promise<boolean>;
}

// Expenses

export interface ExpenseFields {
  familyMemberId: string;
  visitId?: string | null | undefined;
  clinicId?: string | null | undefined;
  paymentDate: string;
  amount: string;
  currency: string;
  category: ExpenseCategory;
  description?: string | null | undefined;
}

export interface ExpenseFilter extends DateRange {
  memberId?: string | undefined;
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
  create(familyId: string, fields: ExpenseFields & { source: RecordSource }): Promise<Expense>;
  findById(familyId: string, id: string): Promise<Expense | null>;
  /** Newest payment first, unless `sort` says otherwise. */
  list(
    familyId: string,
    filter: ExpenseFilter,
    page: PageRequest,
    sort?: SortOrder,
  ): Promise<Page<Expense>>;
  /** All expenses of these visits, oldest payment first. */
  listByVisits(familyId: string, visitIds: readonly string[]): Promise<Expense[]>;
  /** One exact total per currency, sorted by currency code. Currencies are never combined. */
  totalsByCurrency(familyId: string, filter: ExpenseFilter): Promise<CurrencyTotal[]>;
  /** Includes archived members. */
  totalsByMember(
    familyId: string,
    filter: ExpenseFilter,
  ): Promise<(CurrencyTotal & { familyMemberId: string })[]>;
  totalsByCategory(
    familyId: string,
    filter: ExpenseFilter,
  ): Promise<(CurrencyTotal & { category: ExpenseCategory })[]>;
  /** `month` is "YYYY-MM". Months without expenses are left out. */
  totalsByMonth(
    familyId: string,
    filter: ExpenseFilter,
  ): Promise<(CurrencyTotal & { month: string })[]>;
  totalsByVisit(
    familyId: string,
    visitIds: readonly string[],
  ): Promise<(CurrencyTotal & { visitId: string })[]>;
  /** Includes expenses that belong to a clinic through their visit. */
  totalsByClinic(
    familyId: string,
    clinicIds: readonly string[],
  ): Promise<(CurrencyTotal & { clinicId: string })[]>;
  update(familyId: string, id: string, changes: Partial<ExpenseFields>): Promise<Expense | null>;
  /** For when the member of their visit was corrected. */
  moveWithVisit(familyId: string, visitId: string, familyMemberId: string): Promise<void>;
  /** Unlinks the expenses of a visit and gives them the visit's clinic instead. */
  detachFromVisit(familyId: string, visitId: string, clinicId: string | null): Promise<void>;
  delete(familyId: string, id: string): Promise<boolean>;
}

// Attachments

export type NewAttachment = Omit<Attachment, 'id' | 'familyId' | 'createdAt'>;

export interface AttachmentFilter {
  memberId?: string | undefined;
  kind?: AttachmentKind | undefined;
  visitId?: string | undefined;
  expenseId?: string | undefined;
  /** Whether the file is linked to a visit or an expense. */
  linked?: boolean | undefined;
}

export interface AttachmentRepository {
  create(familyId: string, attachment: NewAttachment): Promise<Attachment>;
  findById(familyId: string, id: string): Promise<Attachment | null>;
  /** Newest first. */
  list(familyId: string, filter: AttachmentFilter, page: PageRequest): Promise<Page<Attachment>>;
  /** The keys of all stored files that have a record. */
  listStorageKeys(familyId: string): Promise<string[]>;
  /** All files linked to one of these visits or expenses, newest first. */
  listByLinks(
    familyId: string,
    links: { visitIds?: readonly string[]; expenseIds?: readonly string[] },
  ): Promise<Attachment[]>;
  update(
    familyId: string,
    id: string,
    changes: Partial<Pick<Attachment, 'familyMemberId' | 'kind' | 'visitId' | 'expenseId'>>,
  ): Promise<Attachment | null>;
  /** For when the member of the records they are linked to was corrected. */
  moveWithLinks(
    familyId: string,
    links: { visitIds?: readonly string[]; expenseIds?: readonly string[] },
    familyMemberId: string,
  ): Promise<void>;
  detachFromVisit(familyId: string, visitId: string): Promise<void>;
  detachFromExpense(familyId: string, expenseId: string): Promise<void>;
  delete(familyId: string, id: string): Promise<boolean>;
}

// AI agents

export type NewAgentDraft = Pick<
  AgentDraft,
  'operationType' | 'payload' | 'missingFields' | 'expiresAt'
> & { agentConnectionId?: string | null };

export interface AgentDraftRepository {
  create(familyId: string, draft: NewAgentDraft): Promise<AgentDraft>;
  findById(familyId: string, id: string): Promise<AgentDraft | null>;
  /**
   * Moves a draft from pending to confirmed in one step. Returns null if it is no longer pending,
   * has expired at `now` or has missing fields, so two simultaneous calls cannot both succeed.
   */
  confirm(familyId: string, id: string, now: Date, keepUntil: Date): Promise<AgentDraft | null>;
  /** Stores what the confirmation created, so that repeating it can return the same answer. */
  setResult(familyId: string, id: string, result: DraftResult): Promise<void>;
  /** Moves a draft from pending to cancelled. Returns null if it is no longer pending. */
  cancel(familyId: string, id: string, keepUntil: Date): Promise<AgentDraft | null>;
}

/** Entries can only be added. */
export interface AgentAuditLogRepository {
  append(familyId: string, entry: Omit<AgentAuditLog, 'id' | 'familyId'>): Promise<void>;
}

// Users and sessions. They say whose family it is, so they do not belong to one.

export type UserProfile = Pick<User, 'email' | 'name' | 'avatarUrl'>;
export type NewUser = UserProfile & { identity: Identity };

export interface UserRepository {
  /** Throws DuplicateRecordError if another user has the identity or the email address. */
  create(user: NewUser): Promise<User>;
  findById(id: string): Promise<User | null>;
  findByIdentity(identity: Identity): Promise<User | null>;
  /** Throws DuplicateRecordError if another user has the email address. */
  updateProfile(id: string, changes: Partial<UserProfile>): Promise<User | null>;
}

/** The ID is chosen before saving, because the token that is hashed contains it. */
export type NewSession = Pick<Session, 'id' | 'userId' | 'refreshTokenHash' | 'expiresAt'>;

export interface SessionRepository {
  create(session: NewSession): Promise<Session>;
  /** Also finds expired and revoked sessions. */
  findById(id: string): Promise<Session | null>;
  /**
   * Replaces the token of a session that is neither expired nor revoked, in one atomic step.
   * Returns false if there is none with exactly this user and token.
   */
  rotate(
    current: Pick<Session, 'id' | 'userId' | 'refreshTokenHash'>,
    next: Pick<Session, 'refreshTokenHash' | 'expiresAt'>,
    now: Date,
  ): Promise<boolean>;
  /** Does nothing if the session is unknown or already revoked. */
  revoke(id: string, now: Date): Promise<void>;
}

// Families. The members are scoped to their family, like all records.

/** `id` only for the family that takes over the records from before signing in existed. */
export type NewFamily = Pick<Family, 'ownerUserId' | 'name'> & { id?: string | undefined };

export interface FamilyRepository {
  /** Throws DuplicateRecordError if the user has a family or the ID is taken. */
  create(family: NewFamily): Promise<Family>;
  findById(id: string): Promise<Family | null>;
  findByOwner(userId: string): Promise<Family | null>;
  rename(id: string, name: string): Promise<Family | null>;
  listIds(): Promise<string[]>;
}

export interface FamilyMemberFields {
  firstName: string;
  lastName?: string | null | undefined;
  relationship?: Relationship | undefined;
  dateOfBirth?: string | null | undefined;
}

export interface FamilyMemberRepository {
  /** Throws DuplicateRecordError for a second profile of the owner. */
  create(
    familyId: string,
    fields: FamilyMemberFields & { relationship: Relationship },
  ): Promise<FamilyMember>;
  /** Also finds archived members. */
  findById(familyId: string, id: string): Promise<FamilyMember | null>;
  /** Also finds archived members. */
  findByIds(familyId: string, ids: readonly string[]): Promise<FamilyMember[]>;
  /** The profile with the relationship `self`. */
  findOwner(familyId: string): Promise<FamilyMember | null>;
  /** The owner first, then in the order they were added. */
  list(familyId: string, filter: { archived: boolean }): Promise<FamilyMember[]>;
  update(
    familyId: string,
    id: string,
    changes: Partial<FamilyMemberFields>,
  ): Promise<FamilyMember | null>;
  /** Resolves to null if there is no such member, or if it is already in that state. */
  setArchived(familyId: string, id: string, archivedAt: Date | null): Promise<FamilyMember | null>;
}

export interface Repositories {
  clinics: ClinicRepository;
  visits: VisitRepository;
  expenses: ExpenseRepository;
  attachments: AttachmentRepository;
  agentDrafts: AgentDraftRepository;
  agentAuditLogs: AgentAuditLogRepository;
  users: UserRepository;
  sessions: SessionRepository;
  families: FamilyRepository;
  familyMembers: FamilyMemberRepository;
}
