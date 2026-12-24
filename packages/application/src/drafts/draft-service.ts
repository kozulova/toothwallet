import {
  type AgentAuditLog,
  type AgentDraft,
  DomainError,
  DraftError,
  type DraftOperation,
  type DraftResult,
} from '@toothwallet/domain';
import {
  type ConfirmedDraftDto,
  createClinicSchema,
  createExpenseSchema,
  type DraftDto,
  type DraftWarning,
  type PrepareClinicInput,
  prepareClinicSchema,
  type PrepareExpenseInput,
  prepareExpenseSchema,
  type PrepareVisitInput,
  prepareVisitSchema,
  visitDraftSchema,
} from '@toothwallet/shared';

import type { ClinicService } from '../clinics/clinic-service.js';
import type { RequestContext } from '../context.js';
import type { ExpenseService } from '../expenses/expense-service.js';
import type { Clock, UnitOfWork } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { decideMember, rejectFutureDate } from '../support/rules.js';
import type { VisitService } from '../visits/visit-service.js';
import { type DraftContent, DraftReview } from './draft-review.js';
import { readInput } from './read-input.js';

const HOUR_MS = 60 * 60 * 1000;
const PENDING_FOR_MS = HOUR_MS;
/** A finished draft is kept, so that a repeated call gets the same answer. */
const FINISHED_FOR_MS = 24 * HOUR_MS;

type AuditEntry = Pick<AgentAuditLog, 'resourceType' | 'resourceId'>;

/**
 * Two-phase writes for AI agents (ADR 0004). Preparing checks a record and stores it as a draft.
 * Only confirming the draft saves it, through the same services that the web app uses.
 *
 * A draft never changes. To correct one, the agent prepares another that replaces it.
 */
export class DraftService {
  private readonly draftReview: DraftReview;

  constructor(
    private readonly repositories: Repositories,
    private readonly services: {
      clinics: ClinicService;
      visits: VisitService;
      expenses: ExpenseService;
    },
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
  ) {
    this.draftReview = new DraftReview(repositories);
  }

  /** `input` is checked here, because missing fields are an answer and not an error. */
  async prepareVisit(context: RequestContext, input: unknown): Promise<DraftDto> {
    return this.audited(context, 'prepare', null, async () => {
      const { value, missingFields } = readInput<PrepareVisitInput>(prepareVisitSchema, input);
      const {
        memberName,
        clinicName,
        newClinic,
        expenses = [],
        replacesDraftId,
        ...fields
      } = value;

      const clinic = await this.resolveClinic(context, clinicName, fields.clinicId);
      const member = await this.resolveMember(context, memberName, fields.familyMemberId);
      const visit = { ...fields, familyMemberId: member.id, clinicId: clinic.id };
      await this.services.visits.check(context, {
        visitDate: visit.visitDate,
        clinicId: visit.clinicId,
      });
      const dated = expenses.map((expense) => ({ paymentDate: visit.visitDate, ...expense }));
      dated.forEach(({ paymentDate }, index) =>
        rejectFutureDate(`expenses.${index}.paymentDate`, paymentDate, this.clock),
      );

      return this.store(context, {
        content: {
          type: 'create_visit',
          payload: { visit, newClinic, expenses: dated },
        },
        missingFields: [...member.missingFields, ...missingFields, ...clinic.missingFields],
        warnings: [...member.warnings, ...clinic.warnings],
        replacesDraftId,
      });
    });
  }

  async prepareExpense(context: RequestContext, input: unknown): Promise<DraftDto> {
    return this.audited(context, 'prepare', null, async () => {
      const { value, missingFields } = readInput<PrepareExpenseInput>(prepareExpenseSchema, input);
      const { memberName, clinicName, replacesDraftId, ...fields } = value;

      const clinic = await this.resolveClinic(context, clinicName, fields.clinicId);
      const { visit } = await this.services.expenses.check(context, {
        paymentDate: fields.paymentDate,
        visitId: fields.visitId,
        clinicId: clinic.id,
      });
      const member = await this.resolveMember(context, memberName, fields.familyMemberId, visit);
      const expense = { ...fields, familyMemberId: member.id, clinicId: clinic.id };

      return this.store(context, {
        content: { type: 'create_expense', payload: expense },
        missingFields: [...member.missingFields, ...missingFields, ...clinic.missingFields],
        warnings: [...member.warnings, ...clinic.warnings],
        replacesDraftId,
      });
    });
  }

  async prepareClinic(context: RequestContext, input: unknown): Promise<DraftDto> {
    return this.audited(context, 'prepare', null, async () => {
      const { value, missingFields } = readInput<PrepareClinicInput>(prepareClinicSchema, input);
      const { replacesDraftId, ...clinic } = value;

      return this.store(context, {
        content: { type: 'create_clinic', payload: clinic },
        missingFields,
        replacesDraftId,
      });
    });
  }

  /**
   * What confirming this draft would do now, to show it to the user. Returns the saved record
   * instead if the draft has been confirmed before. Fails like `confirm` would.
   */
  async review(
    context: RequestContext,
    draftId: string,
    operations: readonly DraftOperation[],
  ): Promise<DraftDto | ConfirmedDraftDto> {
    const draft = await this.find(context, draftId, operations);
    if (draft.status === 'confirmed') return this.toConfirmed(context, draft, true);
    return this.audited(context, 'confirm', draft.id, async () => {
      this.requireConfirmable(draft);
      return toDraftDto(draft, await this.draftReview.describe(context.familyId, contentOf(draft)));
    });
  }

  /**
   * Saves a draft. The caller must have asked the user before. Everything is saved, or nothing is.
   * Repeating it returns the record that was saved the first time.
   */
  async confirm(
    context: RequestContext,
    draftId: string,
    operations: readonly DraftOperation[],
  ): Promise<ConfirmedDraftDto> {
    const { familyId } = context;
    const draft = await this.find(context, draftId, operations);
    if (draft.status === 'confirmed') return this.toConfirmed(context, draft, true);

    return this.audited(context, 'confirm', draft.id, async () => {
      this.requireConfirmable(draft);
      const now = this.clock.now();
      const result = await this.unitOfWork.run(async () => {
        // Only one of two simultaneous calls gets the draft.
        const claimed = await this.repositories.agentDrafts.confirm(
          familyId,
          draft.id,
          now,
          later(now, FINISHED_FOR_MS),
        );
        if (!claimed) return null;

        const saved = await this.save(context, claimed);
        await this.repositories.agentDrafts.setResult(familyId, draft.id, saved);
        for (const entry of auditEntries(saved)) await this.log(context, 'confirm', entry);
        return saved;
      });
      if (result) return this.toConfirmed(context, { ...draft, result }, false);

      // Another call was faster.
      const current = await this.find(context, draftId, operations);
      if (current.status === 'confirmed') return this.toConfirmed(context, current, true);
      this.requireConfirmable(current);
      throw new DraftError('DRAFT_EXPIRED', EXPIRED);
    });
  }

  /** Works for every kind of draft. Cancelling twice, or after it expired, succeeds. */
  async cancel(context: RequestContext, draftId: string): Promise<void> {
    const draft = await this.find(context, draftId);
    await this.audited(context, 'cancel', draft.id, () =>
      this.unitOfWork.run(() => this.cancelDraft(context, draft)),
    );
  }

  private async store(
    context: RequestContext,
    {
      content,
      missingFields,
      warnings = [],
      replacesDraftId,
    }: {
      content: DraftContent;
      missingFields: string[];
      warnings?: DraftWarning[];
      replacesDraftId: string | undefined;
    },
  ): Promise<DraftDto> {
    const { familyId } = context;
    const { agentDrafts } = this.repositories;
    const described = await this.draftReview.describe(familyId, content);
    const replaced = replacesDraftId ? await agentDrafts.findById(familyId, replacesDraftId) : null;

    const draft = await this.unitOfWork.run(async () => {
      if (replaced) await this.cancelDraft(context, replaced);
      const created = await agentDrafts.create(familyId, {
        operationType: content.type,
        payload: content.payload,
        missingFields,
        expiresAt: later(this.clock.now(), PENDING_FOR_MS),
      });
      await this.log(context, 'prepare', { resourceType: 'agent_draft', resourceId: created.id });
      return created;
    });
    return toDraftDto(draft, {
      preview: described.preview,
      warnings: [...warnings, ...described.warnings],
    });
  }

  private async cancelDraft(context: RequestContext, draft: AgentDraft): Promise<void> {
    const { familyId } = context;
    const { agentDrafts } = this.repositories;
    const keepUntil = later(this.clock.now(), FINISHED_FOR_MS);
    if (await agentDrafts.cancel(familyId, draft.id, keepUntil)) {
      await this.log(context, 'cancel', { resourceType: 'agent_draft', resourceId: draft.id });
      return;
    }
    if ((await agentDrafts.findById(familyId, draft.id))?.status === 'confirmed') {
      throw new DraftError(
        'DRAFT_ALREADY_CONFIRMED',
        'This record is already saved. The user can change or delete it in Toothwallet.',
      );
    }
  }

  /** Calls the services of the web app, which check every rule again. */
  private async save(context: RequestContext, draft: AgentDraft): Promise<DraftResult> {
    const { clinics, visits, expenses } = this.services;
    switch (draft.operationType) {
      case 'create_clinic': {
        const clinic = await clinics.create(context, createClinicSchema.parse(draft.payload));
        return { clinicId: clinic.id, visitId: null, expenseIds: [] };
      }
      case 'create_expense': {
        const expense = await expenses.create(context, createExpenseSchema.parse(draft.payload));
        return { clinicId: null, visitId: null, expenseIds: [expense.id] };
      }
      case 'create_visit': {
        const payload = visitDraftSchema.parse(draft.payload);
        const clinic = payload.newClinic && (await clinics.create(context, payload.newClinic));
        const visit = await visits.create(context, {
          ...payload.visit,
          clinicId: clinic?.id ?? payload.visit.clinicId,
        });
        const expenseIds: string[] = [];
        for (const { paymentDate = visit.visitDate, ...fields } of payload.expenses) {
          const expense = await expenses.create(context, {
            ...fields,
            paymentDate,
            visitId: visit.id,
          });
          expenseIds.push(expense.id);
        }
        return { clinicId: clinic?.id ?? null, visitId: visit.id, expenseIds };
      }
    }
  }

  private async toConfirmed(
    context: RequestContext,
    { id, operationType, result }: AgentDraft,
    alreadyConfirmed: boolean,
  ): Promise<ConfirmedDraftDto> {
    const { clinics, visits, expenses } = this.services;
    const { clinicId = null, visitId = null, expenseIds = [] } = result ?? {};
    // The user may have deleted a record since.
    const load = async <T>(recordId: string | null | undefined, get: () => Promise<T>) =>
      recordId ? get().catch(nullIfDeleted) : null;
    const expenseId = operationType === 'create_expense' ? expenseIds[0] : null;

    return {
      draftId: id,
      status: 'confirmed',
      alreadyConfirmed,
      visit: await load(visitId, () => visits.get(context, visitId!)),
      expense: await load(expenseId, () => expenses.get(context, expenseId!)),
      clinic: await load(clinicId, () => clinics.get(context, clinicId!)),
    };
  }

  private async resolveMember(
    { familyId }: RequestContext,
    name: string | undefined,
    givenId: string | undefined,
    linkedTo: { familyMemberId: string } | null = null,
  ): Promise<{ id: string | undefined; missingFields: string[]; warnings: DraftWarning[] }> {
    let requested = givenId;
    if (!requested && (name !== undefined || !linkedTo)) {
      const found = await this.draftReview.findMember(familyId, name);
      if (typeof found !== 'string') {
        return { id: undefined, missingFields: ['familyMemberId'], warnings: [found] };
      }
      requested = found;
    }
    const id = await decideMember(familyId, this.repositories.familyMembers, {
      requested,
      linkedTo,
    });
    return { id, missingFields: [], warnings: [] };
  }

  private async resolveClinic(
    { familyId }: RequestContext,
    name: string | undefined,
    clinicId: string | null | undefined,
  ): Promise<{ id: string | undefined; missingFields: string[]; warnings: DraftWarning[] }> {
    if (!name) return { id: clinicId ?? undefined, missingFields: [], warnings: [] };
    const found = await this.draftReview.findClinic(familyId, name);
    return typeof found === 'string'
      ? { id: found, missingFields: [], warnings: [] }
      : { id: undefined, missingFields: ['clinicId'], warnings: [found] };
  }

  private async find(
    { familyId }: RequestContext,
    draftId: string,
    operations?: readonly DraftOperation[],
  ): Promise<AgentDraft> {
    const draft = await this.repositories.agentDrafts.findById(familyId, draftId);
    if (!draft) {
      throw new DraftError(
        'DRAFT_NOT_FOUND',
        'There is no such draft. It may have been removed after it expired. Prepare a new one.',
      );
    }
    if (operations && !operations.includes(draft.operationType)) {
      throw new DraftError(
        'DRAFT_TYPE_MISMATCH',
        'This draft was made for another kind of record. Use the confirm tool that belongs to it.',
      );
    }
    return draft;
  }

  private requireConfirmable({ status, expiresAt, missingFields }: AgentDraft): void {
    if (status === 'cancelled') {
      throw new DraftError(
        'DRAFT_CANCELLED',
        'This draft was cancelled or replaced. Nothing was saved.',
      );
    }
    if (expiresAt <= this.clock.now()) throw new DraftError('DRAFT_EXPIRED', EXPIRED);
    if (missingFields.length > 0) {
      throw new DraftError(
        'DRAFT_INCOMPLETE',
        `Nothing was saved. Ask the user for: ${missingFields.join(', ')}. Then prepare again.`,
      );
    }
  }

  /** Adds a log entry if the operation fails. Successful ones are logged in their transaction. */
  private async audited<T>(
    context: RequestContext,
    action: AgentAuditLog['action'],
    draftId: string | null,
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      await this.log(
        context,
        action,
        { resourceType: 'agent_draft', resourceId: draftId },
        'failed',
      ).catch(() => undefined); // The original error matters more.
      throw error;
    }
  }

  private log(
    { familyId }: RequestContext,
    action: AgentAuditLog['action'],
    entry: AuditEntry,
    operationStatus: AgentAuditLog['operationStatus'] = 'succeeded',
  ): Promise<void> {
    return this.repositories.agentAuditLogs.append(familyId, {
      action,
      ...entry,
      operationStatus,
      timestamp: this.clock.now(),
    });
  }
}

const EXPIRED = 'This draft has expired. Nothing was saved. Prepare it again and ask the user.';

const later = (date: Date, milliseconds: number) => new Date(date.getTime() + milliseconds);

/** The payload was checked when it was prepared, and `save` checks it again. */
const contentOf = ({ operationType, payload }: AgentDraft) => ({ type: operationType, payload });

function toDraftDto(
  { id, status, expiresAt, missingFields }: AgentDraft,
  { preview, warnings }: Pick<DraftDto, 'preview' | 'warnings'>,
): DraftDto {
  return {
    draftId: id,
    status,
    expiresAt: expiresAt.toISOString(),
    missingFields,
    warnings,
    preview,
  };
}

function auditEntries({ clinicId, visitId, expenseIds }: DraftResult): AuditEntry[] {
  return [
    ...(clinicId ? [{ resourceType: 'clinic' as const, resourceId: clinicId }] : []),
    ...(visitId ? [{ resourceType: 'dental_visit' as const, resourceId: visitId }] : []),
    ...expenseIds.map((id) => ({ resourceType: 'expense' as const, resourceId: id })),
  ];
}

function nullIfDeleted(error: unknown): null {
  if (error instanceof DomainError && error.code === 'NOT_FOUND') return null;
  throw error;
}
