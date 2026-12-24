import type { Attachment, Clinic, DentalVisit, Expense, FamilyMember } from '@toothwallet/domain';
import type {
  AttachmentDto,
  ClinicDto,
  CurrencyTotalDto,
  ExpenseDto,
  MemberReferenceDto,
  MemberTotalDto,
  TreatmentDto,
  VisitDetailDto,
  VisitDto,
} from '@toothwallet/shared';

import type { Repositories } from '../repositories.js';

/**
 * Turns records into the responses that the web app and AI agents see, adding the data they need
 * from related records. Loads related records in batches, so a page costs a fixed number of queries.
 *
 * Fields are listed one by one on purpose: internal fields, such as familyId and storageKey, cannot
 * slip through.
 */
export class RecordViews {
  constructor(private readonly repositories: Repositories) {}

  async clinics(familyId: string, clinics: readonly Clinic[]): Promise<ClinicDto[]> {
    const ids = clinics.map(({ id }) => id);
    const visitCounts = await this.repositories.visits.countByClinic(familyId, ids);
    const totals = groupBy(
      await this.repositories.expenses.totalsByClinic(familyId, ids),
      ({ clinicId }) => clinicId,
    );

    return clinics.map((clinic) => {
      const totalsByCurrency = toTotals(totals.get(clinic.id));
      return {
        id: clinic.id,
        name: clinic.name,
        address: clinic.address,
        phone: clinic.phone,
        notes: clinic.notes,
        source: clinic.source,
        createdAt: clinic.createdAt.toISOString(),
        updatedAt: clinic.updatedAt.toISOString(),
        visitCount: visitCounts.get(clinic.id) ?? 0,
        expenseCount: countAll(totalsByCurrency),
        totalsByCurrency,
      };
    });
  }

  async clinic(familyId: string, clinic: Clinic): Promise<ClinicDto> {
    return only(await this.clinics(familyId, [clinic]));
  }

  async visits(familyId: string, visits: readonly DentalVisit[]): Promise<VisitDto[]> {
    const ids = visits.map(({ id }) => id);
    const clinics = await this.clinicsById(familyId, visits);
    const memberOf = await this.members(familyId, visits);
    const totals = groupBy(
      await this.repositories.expenses.totalsByVisit(familyId, ids),
      ({ visitId }) => visitId,
    );
    const expenses = await this.repositories.expenses.listByVisits(familyId, ids);
    const visitOfExpense = new Map(expenses.map(({ id, visitId }) => [id, visitId]));
    const files = await this.repositories.attachments.listByLinks(familyId, {
      visitIds: ids,
      expenseIds: [...visitOfExpense.keys()],
    });
    const filesOf = groupBy(
      files,
      ({ visitId, expenseId }) => visitId ?? visitOfExpense.get(expenseId ?? ''),
    );

    return visits.map((visit) => {
      const totalsByCurrency = toTotals(totals.get(visit.id));
      return {
        id: visit.id,
        member: memberOf(visit),
        visitDate: visit.visitDate,
        clinic: clinicReference(clinics, visit.clinicId),
        dentist: visit.dentist,
        treatments: visit.treatments.map(toTreatmentDto),
        notes: visit.notes,
        totalsByCurrency,
        expenseCount: countAll(totalsByCurrency),
        attachmentCount: filesOf.get(visit.id)?.length ?? 0,
        source: visit.source,
        createdAt: visit.createdAt.toISOString(),
        updatedAt: visit.updatedAt.toISOString(),
      };
    });
  }

  async visitDetail(familyId: string, visit: DentalVisit): Promise<VisitDetailDto> {
    return only(await this.visitDetails(familyId, [visit]));
  }

  async visitDetails(familyId: string, visits: readonly DentalVisit[]): Promise<VisitDetailDto[]> {
    const ids = visits.map(({ id }) => id);
    const summaries = await this.visits(familyId, visits);
    const clinics = await this.clinicsById(familyId, visits);
    const expenses = await this.expenses(
      familyId,
      await this.repositories.expenses.listByVisits(familyId, ids),
    );
    const expensesByVisit = groupBy(expenses, ({ visit }) => visit?.id);
    const visitOfExpense = new Map(expenses.map(({ id, visit }) => [id, visit?.id]));
    const files = await this.repositories.attachments.listByLinks(familyId, {
      visitIds: ids,
      expenseIds: [...visitOfExpense.keys()],
    });
    const filesByVisit = groupBy(
      files,
      ({ visitId, expenseId }) => visitId ?? visitOfExpense.get(expenseId ?? ''),
    );
    const fileViews = byId(await this.attachments(familyId, files));

    return visits.map((visit, index) => {
      const clinic = visit.clinicId ? clinics.get(visit.clinicId) : undefined;
      return {
        ...summaries[index]!,
        clinic: clinic
          ? { id: clinic.id, name: clinic.name, address: clinic.address, phone: clinic.phone }
          : null,
        expenses: expensesByVisit.get(visit.id) ?? [],
        attachments: (filesByVisit.get(visit.id) ?? []).map(({ id }) => fileViews.get(id)!),
      };
    });
  }

  async expenses(familyId: string, expenses: readonly Expense[]): Promise<ExpenseDto[]> {
    const visits = byId(
      await this.repositories.visits.findByIds(familyId, uniqueIds(expenses, 'visitId')),
    );
    const clinics = await this.clinicsById(familyId, [...expenses, ...visits.values()]);
    const memberOf = await this.members(familyId, expenses);
    const files = await this.repositories.attachments.listByLinks(familyId, {
      expenseIds: expenses.map(({ id }) => id),
    });
    const filesOf = groupBy(files, ({ expenseId }) => expenseId);

    return expenses.map((expense) => {
      const visit = expense.visitId ? visits.get(expense.visitId) : undefined;
      return {
        id: expense.id,
        member: memberOf(expense),
        paymentDate: expense.paymentDate,
        amount: expense.amount,
        currency: expense.currency,
        category: expense.category,
        description: expense.description,
        visit: visit ? { id: visit.id, visitDate: visit.visitDate } : null,
        clinic: clinicReference(clinics, visit ? visit.clinicId : expense.clinicId),
        attachmentCount: filesOf.get(expense.id)?.length ?? 0,
        source: expense.source,
        createdAt: expense.createdAt.toISOString(),
        updatedAt: expense.updatedAt.toISOString(),
      };
    });
  }

  async expense(familyId: string, expense: Expense): Promise<ExpenseDto> {
    return only(await this.expenses(familyId, [expense]));
  }

  async attachments(
    familyId: string,
    attachments: readonly Attachment[],
  ): Promise<AttachmentDto[]> {
    const memberOf = await this.members(familyId, attachments);

    return attachments.map((attachment) => ({
      id: attachment.id,
      member: memberOf(attachment),
      kind: attachment.kind,
      visitId: attachment.visitId,
      expenseId: attachment.expenseId,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      size: attachment.size,
      createdAt: attachment.createdAt.toISOString(),
    }));
  }

  async attachment(familyId: string, attachment: Attachment): Promise<AttachmentDto> {
    return only(await this.attachments(familyId, [attachment]));
  }

  /** The owner first, then in the order they were added. Never by amount, see BR-1. */
  async memberTotals(
    familyId: string,
    totals: readonly (CurrencyTotalDto & { familyMemberId: string })[],
  ): Promise<MemberTotalDto[]> {
    const ids = uniqueIds(totals, 'familyMemberId');
    const members = (await this.repositories.familyMembers.findByIds(familyId, ids)).sort(
      (a, b) =>
        Number(b.relationship === 'self') - Number(a.relationship === 'self') ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    );
    const totalsOf = groupBy(totals, ({ familyMemberId }) => familyMemberId);

    return members.flatMap((member) =>
      toTotals(totalsOf.get(member.id)).map((total) => ({
        member: toMemberReference(member),
        ...total,
      })),
    );
  }

  /** Loads the members of these records and returns a function that names the one of a record. */
  private async members(familyId: string, records: readonly { familyMemberId: string }[]) {
    const ids = uniqueIds(records, 'familyMemberId');
    const members = byId(await this.repositories.familyMembers.findByIds(familyId, ids));

    return ({ familyMemberId }: { familyMemberId: string }): MemberReferenceDto => {
      const member = members.get(familyMemberId);
      // Members are never deleted.
      if (!member) throw new Error('A record belongs to a family member who does not exist.');
      return toMemberReference(member);
    };
  }

  async clinicsById(
    familyId: string,
    records: readonly { clinicId: string | null }[],
  ): Promise<Map<string, Clinic>> {
    return byId(
      await this.repositories.clinics.findByIds(familyId, uniqueIds(records, 'clinicId')),
    );
  }
}

export const toMemberReference = (member: FamilyMember): MemberReferenceDto => ({
  id: member.id,
  firstName: member.firstName,
  lastName: member.lastName,
  isArchived: member.archivedAt !== null,
});

export function clinicReference(clinics: Map<string, Clinic>, clinicId: string | null) {
  const clinic = clinicId ? clinics.get(clinicId) : undefined;
  return clinic ? { id: clinic.id, name: clinic.name } : null;
}

export function toTreatmentDto(treatment: DentalVisit['treatments'][number]): TreatmentDto {
  return {
    id: treatment.id,
    type: treatment.type,
    description: treatment.description,
    toothNumbers: treatment.toothNumbers,
    toothSystem: treatment.toothSystem,
  };
}

function byId<T extends { id: string }>(records: readonly T[]): Map<string, T> {
  return new Map(records.map((record) => [record.id, record]));
}

function uniqueIds<Key extends string>(
  records: readonly Record<Key, string | null>[],
  key: Key,
): string[] {
  return [...new Set(records.map((record) => record[key]).filter((id) => id !== null))];
}

function groupBy<T>(
  records: readonly T[],
  keyOf: (record: T) => string | null | undefined,
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    const key = keyOf(record);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  return groups;
}

/** Drops the ID that a total was grouped by. */
function toTotals(totals: readonly CurrencyTotalDto[] = []): CurrencyTotalDto[] {
  return totals.map(({ currency, total, count }) => ({ currency, total, count }));
}

function countAll(totals: readonly CurrencyTotalDto[]): number {
  return totals.reduce((sum, { count }) => sum + count, 0);
}

function only<T>([first]: readonly T[]): T {
  if (first === undefined) throw new Error('Expected one record');
  return first;
}
