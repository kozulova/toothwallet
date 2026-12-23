import type {
  AgentAuditLog,
  AgentDraft,
  Attachment,
  Clinic,
  DentalVisit,
  Dentist,
  DraftResult,
  Expense,
  Treatment,
} from '@toothwallet/domain';
import type { Types } from 'mongoose';

/**
 * Records as MongoDB stores them: like the domain types, but with ObjectId and Decimal128. They stay
 * inside this package. Repositories translate them to domain types.
 */
type Stored<Entity, References extends keyof Entity = never> = Omit<
  Entity,
  'id' | 'ownerId' | References
> & { _id: Types.ObjectId; ownerId: Types.ObjectId } & Record<References, Types.ObjectId | null>;

export type ClinicDocument = Stored<Clinic>;

export type TreatmentDocument = Omit<Treatment, 'id'> & { _id: Types.ObjectId };

export type DentalVisitDocument = Omit<Stored<DentalVisit, 'clinicId'>, 'treatments'> & {
  dentist: Dentist | null;
  treatments: TreatmentDocument[];
};

export type ExpenseDocument = Omit<Stored<Expense, 'visitId' | 'clinicId'>, 'amount'> & {
  amount: Types.Decimal128;
};

export type AttachmentDocument = Stored<Attachment, 'visitId' | 'expenseId'>;

export type DraftResultDocument = {
  [Key in keyof DraftResult]: DraftResult[Key] extends string[]
    ? Types.ObjectId[]
    : Types.ObjectId | null;
};

export type AgentDraftDocument = Omit<Stored<AgentDraft, 'agentConnectionId'>, 'result'> & {
  result: DraftResultDocument | null;
};

export type AgentAuditLogDocument = Stored<AgentAuditLog, 'resourceId'>;
