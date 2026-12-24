import type { TOOTH_SYSTEM } from './teeth.js';

/** The records Toothwallet keeps. IDs are 24-character hex strings. See docs/DATA_MODEL.md. */

export const TREATMENT_TYPES = [
  'consultation',
  'diagnostics',
  'cleaning',
  'filling',
  'root_canal',
  'extraction',
  'crown',
  'implant',
  'orthodontics',
  'surgery',
  'other',
] as const;
export type TreatmentType = (typeof TREATMENT_TYPES)[number];

export const EXPENSE_CATEGORIES = [
  'consultation',
  'diagnostics',
  'cleaning',
  'filling',
  'root_canal',
  'extraction',
  'crown',
  'implant',
  'orthodontics',
  'surgery',
  'medication',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** How a record was created. Later edits do not change it. */
export const RECORD_SOURCES = ['web', 'mcp'] as const;
export type RecordSource = (typeof RECORD_SOURCES)[number];

export const ATTACHMENT_KINDS = ['xray', 'receipt', 'treatment_plan', 'photo', 'other'] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type AttachmentMimeType = (typeof ATTACHMENT_MIME_TYPES)[number];

export const DRAFT_OPERATIONS = ['create_visit', 'create_expense', 'create_clinic'] as const;
export type DraftOperation = (typeof DRAFT_OPERATIONS)[number];

export const DRAFT_STATUSES = ['pending', 'confirmed', 'cancelled'] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

export const AUDIT_ACTIONS = ['prepare', 'confirm', 'cancel'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_RESOURCE_TYPES = ['agent_draft', 'dental_visit', 'expense', 'clinic'] as const;
export type AuditResourceType = (typeof AUDIT_RESOURCE_TYPES)[number];

export const OPERATION_STATUSES = ['succeeded', 'failed'] as const;
export type OperationStatus = (typeof OPERATION_STATUSES)[number];

/** Longest accepted texts, in characters. */
export const MAX_LENGTH = {
  name: 120,
  phone: 40,
  address: 300,
  description: 500,
  notes: 5_000,
  fileName: 255,
} as const;

export const MAX_TREATMENTS_PER_VISIT = 30;
export const MAX_EXPENSES_PER_DRAFT = 10;

interface StoredRecord {
  id: string;
  familyId: string;
  createdAt: Date;
}

/** A record about the treatment of one person. Clinics are shared by the family. */
interface MemberRecord {
  familyMemberId: string;
}

interface EditableRecord extends StoredRecord {
  source: RecordSource;
  updatedAt: Date;
}

export interface Clinic extends EditableRecord {
  name: string;
  address: string | null;
  phone: string | null;
  notes: string | null;
}

export interface Dentist {
  name: string;
  specialty: string | null;
}

export interface Treatment {
  id: string;
  type: TreatmentType;
  description: string | null;
  /** Empty when the treatment concerns no specific tooth, or the user does not remember it. */
  toothNumbers: number[];
  toothSystem: typeof TOOTH_SYSTEM;
}

export interface DentalVisit extends EditableRecord, MemberRecord {
  visitDate: string;
  clinicId: string | null;
  dentist: Dentist | null;
  treatments: Treatment[];
  notes: string | null;
}

/** Linked to a visit, it always has the member of that visit. */
export interface Expense extends EditableRecord, MemberRecord {
  visitId: string | null;
  /** Only for an expense without a visit. Otherwise the visit's clinic applies. */
  clinicId: string | null;
  paymentDate: string;
  /** Decimal string with the decimal places of the currency, such as "120.50". */
  amount: string;
  currency: string;
  category: ExpenseCategory;
  description: string | null;
}

/**
 * Metadata only. The file itself is in file storage under `storageKey`. Linked to a visit or an
 * expense, it always has the member of that record.
 */
export interface Attachment extends StoredRecord, MemberRecord {
  kind: AttachmentKind;
  visitId: string | null;
  expenseId: string | null;
  fileName: string;
  mimeType: AttachmentMimeType;
  size: number;
  storageKey: string;
}

/** IDs of the records a confirmed draft created. */
export interface DraftResult {
  clinicId: string | null;
  visitId: string | null;
  expenseIds: string[];
}

/** A record prepared by an AI agent that waits for the user's confirmation. */
export interface AgentDraft extends StoredRecord {
  agentConnectionId: string | null;
  operationType: DraftOperation;
  payload: Record<string, unknown>;
  status: DraftStatus;
  /** Required fields the agent has not provided. The draft cannot be confirmed until it is empty. */
  missingFields: string[];
  result: DraftResult | null;
  expiresAt: Date;
  updatedAt: Date;
}

/** Says what an agent did, never what the record contains. */
export interface AgentAuditLog {
  id: string;
  familyId: string;
  action: AuditAction;
  resourceType: AuditResourceType;
  /** Null when the operation failed before anything was created. */
  resourceId: string | null;
  operationStatus: OperationStatus;
  timestamp: Date;
}
