import type {
  AgentAuditLog,
  AgentDraft,
  Attachment,
  Clinic,
  DentalVisit,
  Dentist,
  DraftResult,
  Expense,
  Family,
  FamilyMember,
  Session,
  Treatment,
  User,
} from '@toothwallet/domain';
import type { Types } from 'mongoose';

/**
 * Records as MongoDB stores them: like the domain types, but with ObjectId and Decimal128. They stay
 * inside this package. Repositories translate them to domain types.
 */
type Stored<Entity, References extends keyof Entity = never> = Omit<
  Entity,
  'id' | 'familyId' | References
> & { _id: Types.ObjectId; familyId: Types.ObjectId } & Record<References, Types.ObjectId | null>;

export type ClinicDocument = Stored<Clinic>;

export type TreatmentDocument = Omit<Treatment, 'id'> & { _id: Types.ObjectId };

type OfMember = { familyMemberId: Types.ObjectId };

export type DentalVisitDocument = Omit<
  Stored<DentalVisit, 'clinicId'>,
  'treatments' | keyof OfMember
> &
  OfMember & {
    dentist: Dentist | null;
    treatments: TreatmentDocument[];
  };

export type ExpenseDocument = Omit<
  Stored<Expense, 'visitId' | 'clinicId'>,
  'amount' | keyof OfMember
> &
  OfMember & {
    amount: Types.Decimal128;
  };

export type AttachmentDocument = Omit<Stored<Attachment, 'visitId' | 'expenseId'>, keyof OfMember> &
  OfMember;

export type DraftResultDocument = {
  [Key in keyof DraftResult]: DraftResult[Key] extends string[]
    ? Types.ObjectId[]
    : Types.ObjectId | null;
};

export type AgentDraftDocument = Omit<Stored<AgentDraft, 'agentConnectionId'>, 'result'> & {
  result: DraftResultDocument | null;
};

export type AgentAuditLogDocument = Stored<AgentAuditLog, 'resourceId'>;

export type UserDocument = Omit<User, 'id'> & { _id: Types.ObjectId; emailNormalized: string };

export type SessionDocument = Omit<Session, 'id' | 'userId'> & {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
};

export type FamilyDocument = Omit<Family, 'id' | 'ownerUserId'> & {
  _id: Types.ObjectId;
  ownerUserId: Types.ObjectId;
};

export type FamilyMemberDocument = Omit<FamilyMember, 'id' | 'familyId'> & {
  _id: Types.ObjectId;
  familyId: Types.ObjectId;
};
