import type { Connection, Model } from 'mongoose';

import type {
  AgentAuditLogDocument,
  AgentDraftDocument,
  AttachmentDocument,
  ClinicDocument,
  DentalVisitDocument,
  ExpenseDocument,
  FamilyDocument,
  FamilyMemberDocument,
  SessionDocument,
  UserDocument,
} from './documents.js';
import { agentAuditLogSchema } from './schemas/agent-audit-log.schema.js';
import { agentDraftSchema } from './schemas/agent-draft.schema.js';
import { attachmentSchema } from './schemas/attachment.schema.js';
import { clinicSchema } from './schemas/clinic.schema.js';
import { dentalVisitSchema } from './schemas/dental-visit.schema.js';
import { expenseSchema } from './schemas/expense.schema.js';
import { familySchema } from './schemas/family.schema.js';
import { familyMemberSchema } from './schemas/family-member.schema.js';
import { sessionSchema } from './schemas/session.schema.js';
import { userSchema } from './schemas/user.schema.js';

export interface Models {
  Clinic: Model<ClinicDocument>;
  DentalVisit: Model<DentalVisitDocument>;
  Expense: Model<ExpenseDocument>;
  Attachment: Model<AttachmentDocument>;
  AgentDraft: Model<AgentDraftDocument>;
  AgentAuditLog: Model<AgentAuditLogDocument>;
  User: Model<UserDocument>;
  Session: Model<SessionDocument>;
  Family: Model<FamilyDocument>;
  FamilyMember: Model<FamilyMemberDocument>;
}

/** Registers the models on one connection rather than globally. */
export function createModels(connection: Connection): Models {
  return {
    Clinic: connection.model<ClinicDocument>('Clinic', clinicSchema),
    DentalVisit: connection.model<DentalVisitDocument>('DentalVisit', dentalVisitSchema),
    Expense: connection.model<ExpenseDocument>('Expense', expenseSchema),
    Attachment: connection.model<AttachmentDocument>('Attachment', attachmentSchema),
    AgentDraft: connection.model<AgentDraftDocument>('AgentDraft', agentDraftSchema),
    AgentAuditLog: connection.model<AgentAuditLogDocument>('AgentAuditLog', agentAuditLogSchema),
    User: connection.model<UserDocument>('User', userSchema),
    Session: connection.model<SessionDocument>('Session', sessionSchema),
    Family: connection.model<FamilyDocument>('Family', familySchema),
    FamilyMember: connection.model<FamilyMemberDocument>('FamilyMember', familyMemberSchema),
  };
}
