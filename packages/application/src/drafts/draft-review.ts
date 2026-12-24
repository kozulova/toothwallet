import {
  type Clinic,
  comparableName,
  type FamilyMember,
  normalizeAmount,
  toothName,
} from '@toothwallet/domain';
import type {
  CreateClinicInput,
  CreateExpenseInput,
  DraftPreview,
  DraftWarning,
  PreviewExpense,
  VisitDraft,
  VisitExpenseInput,
} from '@toothwallet/shared';

import type { Repositories } from '../repositories.js';
import { all } from '../support/pages.js';
import type { Incomplete } from './read-input.js';

export type DraftContent =
  | { type: 'create_visit'; payload: Incomplete<VisitDraft> }
  | { type: 'create_expense'; payload: Incomplete<CreateExpenseInput> }
  | { type: 'create_clinic'; payload: Incomplete<CreateClinicInput> };

const MAX_SUGGESTIONS = 5;

/** Shows what a draft would save, and what the user should know before agreeing to it. */
export class DraftReview {
  constructor(private readonly repositories: Repositories) {}

  async describe(
    familyId: string,
    { type, payload }: DraftContent,
  ): Promise<{ preview: DraftPreview; warnings: DraftWarning[] }> {
    switch (type) {
      case 'create_visit':
        return this.describeVisit(familyId, payload);
      case 'create_expense':
        return this.describeExpense(familyId, payload);
      case 'create_clinic':
        return {
          preview: {
            type: 'clinic',
            name: payload.name ?? null,
            address: payload.address ?? null,
            phone: payload.phone ?? null,
            notes: payload.notes ?? null,
          },
          warnings: await this.similarClinics(familyId, payload.name),
        };
    }
  }

  /**
   * Finds an existing clinic by name, ignoring case, spaces and punctuation. Without exactly one
   * match, it returns a warning: a clinic is never guessed and never created here.
   */
  async findClinic(familyId: string, name: string): Promise<string | DraftWarning> {
    const clinics = await this.clinics(familyId);
    const matches = clinics.filter(
      (clinic) => comparableName(clinic.name) === comparableName(name),
    );
    if (matches.length === 1 && matches[0]) return matches[0].id;
    if (matches.length > 1) {
      return {
        code: 'CLINIC_AMBIGUOUS',
        message: 'Several clinics have this name. Ask the user which one, then use its clinicId.',
        related: matches.map(toReference),
      };
    }
    return {
      code: 'CLINIC_NOT_FOUND',
      message:
        'There is no clinic with this name. Ask the user whether one of the related clinics is ' +
        'meant, whether it is a new clinic, or whether to leave the clinic out.',
      related: clinics
        .filter((clinic) => overlaps(comparableName(clinic.name), comparableName(name)))
        .slice(0, MAX_SUGGESTIONS)
        .map(toReference),
    };
  }

  /**
   * Finds out whom a record is about. If that is not certain, it returns a warning that lists
   * everyone. Without a name, only a family of one leaves no doubt.
   */
  async findMember(familyId: string, name: string | undefined): Promise<string | DraftWarning> {
    const members = await this.repositories.familyMembers.list(familyId, { archived: false });
    const wanted = name === undefined ? undefined : comparableName(name);
    const matches =
      wanted === undefined
        ? members
        : members.filter((member) =>
            [member.firstName, nameOf(member)].some((known) => comparableName(known) === wanted),
          );
    if (matches.length === 1 && matches[0]) return matches[0].id;

    const related = (matches.length > 0 ? matches : members).map((member) => ({
      id: member.id,
      name: nameOf(member),
    }));
    if (name !== undefined && matches.length === 0) {
      return {
        code: 'MEMBER_NOT_FOUND',
        message:
          'Nobody in the family has this name. Ask the user who is meant. New members can only ' +
          'be added in the Toothwallet web app.',
        related,
      };
    }
    return {
      code: 'MEMBER_UNCLEAR',
      message: 'It is not clear who this is about. Ask the user, then use the familyMemberId.',
      related,
    };
  }

  private async member(familyId: string, id: string | undefined) {
    const member = id ? await this.repositories.familyMembers.findById(familyId, id) : null;
    return member && { id: member.id, name: nameOf(member) };
  }

  private async describeVisit(
    familyId: string,
    { visit = {}, newClinic, expenses = [] }: Incomplete<VisitDraft>,
  ) {
    const { familyMemberId, visitDate, clinicId, dentist, treatments = [], notes } = visit;
    const warnings: DraftWarning[] = [];
    if (treatments.length === 0) {
      warnings.push({
        code: 'NO_TREATMENTS',
        message: 'No treatment was given. Ask the user what was done, if that is still open.',
        related: [],
      });
    }
    if (newClinic) warnings.push(...(await this.similarClinics(familyId, newClinic.name)));
    if (visitDate)
      warnings.push(...(await this.sameDayVisits(familyId, visitDate, familyMemberId)));
    for (const expense of expenses) {
      warnings.push(...(await this.sameExpenses(familyId, expense, familyMemberId)));
    }

    const preview: DraftPreview = {
      type: 'visit',
      member: await this.member(familyId, familyMemberId),
      visitDate: visitDate ?? null,
      clinic: newClinic?.name
        ? { id: null, name: newClinic.name, isNew: true }
        : await this.clinic(familyId, clinicId),
      dentist: dentist?.name ? { name: dentist.name, specialty: dentist.specialty ?? null } : null,
      treatments: treatments.map(({ type, description, toothNumbers = [] }) => ({
        type: type ?? null,
        description: description ?? null,
        teeth: toothNumbers.map((toothNumber) => ({ toothNumber, name: toothName(toothNumber) })),
      })),
      notes: notes ?? null,
      expenses: expenses.map(toPreviewExpense),
    };
    return { preview, warnings };
  }

  private async describeExpense(familyId: string, expense: Incomplete<CreateExpenseInput>) {
    const visit = expense.visitId
      ? await this.repositories.visits.findById(familyId, expense.visitId)
      : null;
    const familyMemberId = visit?.familyMemberId ?? expense.familyMemberId;
    const preview: DraftPreview = {
      type: 'expense',
      member: await this.member(familyId, familyMemberId),
      ...toPreviewExpense(expense),
      visit: visit && { id: visit.id, visitDate: visit.visitDate },
      clinic: await this.clinic(familyId, visit ? visit.clinicId : expense.clinicId),
    };
    return { preview, warnings: await this.sameExpenses(familyId, expense, familyMemberId) };
  }

  private async clinic(familyId: string, id: string | null | undefined) {
    const clinic = id ? await this.repositories.clinics.findById(familyId, id) : null;
    return clinic && { ...toReference(clinic), isNew: false };
  }

  private clinics(familyId: string): Promise<Clinic[]> {
    return all((page) => this.repositories.clinics.list(familyId, {}, page));
  }

  private async similarClinics(familyId: string, name = ''): Promise<DraftWarning[]> {
    const similar = (await this.clinics(familyId)).filter(
      (clinic) => comparableName(clinic.name) === comparableName(name),
    );
    if (similar.length === 0) return [];
    return [
      {
        code: 'SIMILAR_CLINIC',
        message: 'A clinic with this name already exists. Ask the user whether it is the same one.',
        related: similar.map(toReference),
      },
    ];
  }

  private async sameDayVisits(
    familyId: string,
    date: string,
    memberId: string | undefined,
  ): Promise<DraftWarning[]> {
    // Without a person, another one's visit would look like a duplicate.
    if (!memberId) return [];
    const { items } = await this.repositories.visits.list(
      familyId,
      { memberId, from: date, to: date },
      { page: 1, pageSize: MAX_SUGGESTIONS },
    );
    if (items.length === 0) return [];
    return [
      {
        code: 'POSSIBLE_DUPLICATE_VISIT',
        message: 'A visit on this date is already saved. Ask the user whether this is another one.',
        related: items.map(({ id, visitDate }) => ({ id, name: `Visit on ${visitDate}` })),
      },
    ];
  }

  private async sameExpenses(
    familyId: string,
    { paymentDate, amount, currency }: Incomplete<CreateExpenseInput | VisitExpenseInput>,
    memberId: string | undefined,
  ): Promise<DraftWarning[]> {
    if (!memberId || !paymentDate || !amount || !currency) return [];
    const exact = normalizeAmount(amount, currency);
    const sameDay = await all((page) =>
      this.repositories.expenses.list(
        familyId,
        { memberId, from: paymentDate, to: paymentDate, currency },
        page,
      ),
    );
    const same = sameDay.filter((expense) => expense.amount === exact);
    if (same.length === 0) return [];
    return [
      {
        code: 'POSSIBLE_DUPLICATE_EXPENSE',
        message:
          'An expense with this date, amount and currency is already saved. ' +
          'Ask the user whether this is another one.',
        related: same.map(({ id }) => ({ id, name: `${exact} ${currency} on ${paymentDate}` })),
      },
    ];
  }
}

const toReference = ({ id, name }: Clinic) => ({ id, name });

const nameOf = ({ firstName, lastName }: FamilyMember): string =>
  [firstName, lastName].filter(Boolean).join(' ');

const overlaps = (a: string, b: string): boolean =>
  a !== '' && b !== '' && (a.includes(b) || b.includes(a));

/** The amount looks as it will be saved: "250" USD is "250.00". */
function toPreviewExpense(
  expense: Incomplete<CreateExpenseInput | VisitExpenseInput>,
): PreviewExpense {
  const { paymentDate, amount, currency, category, description } = expense;
  return {
    paymentDate: paymentDate ?? null,
    amount: (amount && currency ? normalizeAmount(amount, currency) : amount) ?? null,
    currency: currency ?? null,
    category: category ?? null,
    description: description ?? null,
  };
}
