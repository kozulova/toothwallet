import { type Clinic, comparableName, normalizeAmount, toothName } from '@toothwallet/domain';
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
    ownerId: string,
    { type, payload }: DraftContent,
  ): Promise<{ preview: DraftPreview; warnings: DraftWarning[] }> {
    switch (type) {
      case 'create_visit':
        return this.describeVisit(ownerId, payload);
      case 'create_expense':
        return this.describeExpense(ownerId, payload);
      case 'create_clinic':
        return {
          preview: {
            type: 'clinic',
            name: payload.name ?? null,
            address: payload.address ?? null,
            phone: payload.phone ?? null,
            notes: payload.notes ?? null,
          },
          warnings: await this.similarClinics(ownerId, payload.name),
        };
    }
  }

  /**
   * Finds an existing clinic by name, ignoring case, spaces and punctuation. Without exactly one
   * match, it returns a warning: a clinic is never guessed and never created here.
   */
  async findClinic(ownerId: string, name: string): Promise<string | DraftWarning> {
    const clinics = await this.clinics(ownerId);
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

  private async describeVisit(
    ownerId: string,
    { visit = {}, newClinic, expenses = [] }: Incomplete<VisitDraft>,
  ) {
    const { visitDate, clinicId, dentist, treatments = [], notes } = visit;
    const warnings: DraftWarning[] = [];
    if (treatments.length === 0) {
      warnings.push({
        code: 'NO_TREATMENTS',
        message: 'No treatment was given. Ask the user what was done, if that is still open.',
        related: [],
      });
    }
    if (newClinic) warnings.push(...(await this.similarClinics(ownerId, newClinic.name)));
    if (visitDate) warnings.push(...(await this.sameDayVisits(ownerId, visitDate)));
    for (const expense of expenses) warnings.push(...(await this.sameExpenses(ownerId, expense)));

    const preview: DraftPreview = {
      type: 'visit',
      visitDate: visitDate ?? null,
      clinic: newClinic?.name
        ? { id: null, name: newClinic.name, isNew: true }
        : await this.clinic(ownerId, clinicId),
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

  private async describeExpense(ownerId: string, expense: Incomplete<CreateExpenseInput>) {
    const visit = expense.visitId
      ? await this.repositories.visits.findById(ownerId, expense.visitId)
      : null;
    const preview: DraftPreview = {
      type: 'expense',
      ...toPreviewExpense(expense),
      visit: visit && { id: visit.id, visitDate: visit.visitDate },
      clinic: await this.clinic(ownerId, visit ? visit.clinicId : expense.clinicId),
    };
    return { preview, warnings: await this.sameExpenses(ownerId, expense) };
  }

  private async clinic(ownerId: string, id: string | null | undefined) {
    const clinic = id ? await this.repositories.clinics.findById(ownerId, id) : null;
    return clinic && { ...toReference(clinic), isNew: false };
  }

  private clinics(ownerId: string): Promise<Clinic[]> {
    return all((page) => this.repositories.clinics.list(ownerId, {}, page));
  }

  private async similarClinics(ownerId: string, name = ''): Promise<DraftWarning[]> {
    const similar = (await this.clinics(ownerId)).filter(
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

  private async sameDayVisits(ownerId: string, date: string): Promise<DraftWarning[]> {
    const { items } = await this.repositories.visits.list(
      ownerId,
      { from: date, to: date },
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
    ownerId: string,
    { paymentDate, amount, currency }: Incomplete<CreateExpenseInput | VisitExpenseInput>,
  ): Promise<DraftWarning[]> {
    if (!paymentDate || !amount || !currency) return [];
    const exact = normalizeAmount(amount, currency);
    const sameDay = await all((page) =>
      this.repositories.expenses.list(
        ownerId,
        { from: paymentDate, to: paymentDate, currency },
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
