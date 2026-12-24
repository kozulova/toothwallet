import type { Repositories } from '@toothwallet/application';

import type { Models } from '../models.js';
import { MongoAgentAuditLogRepository } from './agent-audit-log.repository.js';
import { MongoAgentDraftRepository } from './agent-draft.repository.js';
import { MongoAttachmentRepository } from './attachment.repository.js';
import { MongoClinicRepository } from './clinic.repository.js';
import { MongoExpenseRepository } from './expense.repository.js';
import { MongoFamilyRepository } from './family.repository.js';
import { MongoFamilyMemberRepository } from './family-member.repository.js';
import { MongoSessionRepository } from './session.repository.js';
import { MongoUserRepository } from './user.repository.js';
import { MongoVisitRepository } from './visit.repository.js';

export function createRepositories(models: Models): Repositories {
  return {
    clinics: new MongoClinicRepository(models.Clinic),
    visits: new MongoVisitRepository(models.DentalVisit),
    expenses: new MongoExpenseRepository(models.Expense, models.DentalVisit),
    attachments: new MongoAttachmentRepository(models.Attachment),
    agentDrafts: new MongoAgentDraftRepository(models.AgentDraft),
    agentAuditLogs: new MongoAgentAuditLogRepository(models.AgentAuditLog),
    users: new MongoUserRepository(models.User),
    sessions: new MongoSessionRepository(models.Session),
    families: new MongoFamilyRepository(models.Family),
    familyMembers: new MongoFamilyMemberRepository(models.FamilyMember),
  };
}
