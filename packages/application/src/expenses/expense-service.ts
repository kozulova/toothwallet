import {
  type DentalVisit,
  type Expense,
  normalizeAmount,
  notFound,
  validationError,
} from '@toothwallet/domain';
import {
  AMOUNT_MESSAGE,
  CLINIC_AND_VISIT_MESSAGE,
  type CreateExpenseInput,
  type ExpenseDto,
  type ExpenseSummaryDto,
  type ExpenseSummaryQuery,
  type ListExpensesQuery,
  type PageOf,
  type UpdateExpenseInput,
} from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Clock, UnitOfWork } from '../ports.js';
import type { ExpenseFilter, Repositories } from '../repositories.js';
import { toMonthlyTotals } from '../support/monthly-totals.js';
import type { RecordViews } from '../support/record-views.js';
import { decideMember, rejectFutureDate, requireReference } from '../support/rules.js';

export class ExpenseService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  async list(
    { familyId }: RequestContext,
    { page, pageSize, sort, ...query }: ListExpensesQuery,
  ): Promise<PageOf<ExpenseDto>> {
    const { items, totalItems } = await this.repositories.expenses.list(
      familyId,
      toFilter(query),
      { page, pageSize },
      sort,
    );
    return { items: await this.views.expenses(familyId, items), page, pageSize, totalItems };
  }

  /** Every total is for one currency. */
  async summarize(
    { familyId }: RequestContext,
    query: ExpenseSummaryQuery,
  ): Promise<ExpenseSummaryDto> {
    const { expenses } = this.repositories;
    const filter = toFilter(query);

    return {
      totalsByCurrency: await expenses.totalsByCurrency(familyId, filter),
      byCategory: await expenses.totalsByCategory(familyId, filter),
      byMember: await this.views.memberTotals(
        familyId,
        await expenses.totalsByMember(familyId, filter),
      ),
      byMonth: toMonthlyTotals(await expenses.totalsByMonth(familyId, filter)),
    };
  }

  async get({ familyId }: RequestContext, id: string): Promise<ExpenseDto> {
    return this.views.expense(familyId, await this.find(familyId, id));
  }

  async create(context: RequestContext, input: CreateExpenseInput): Promise<ExpenseDto> {
    const { familyId, source } = context;
    const { visit } = await this.check(context, input);
    const familyMemberId = await decideMember(familyId, this.repositories.familyMembers, {
      requested: input.familyMemberId,
      linkedTo: visit,
    });
    const expense = await this.repositories.expenses.create(familyId, {
      ...input,
      familyMemberId,
      source,
    });
    return this.views.expense(familyId, expense);
  }

  /** With another member, the files of the expense move along. */
  async update(
    context: RequestContext,
    id: string,
    input: UpdateExpenseInput,
  ): Promise<ExpenseDto> {
    const { familyId } = context;
    const current = await this.find(familyId, id);
    // The visit's clinic replaces the expense's own.
    const changes = input.visitId ? { ...input, clinicId: null } : input;
    checkCombination(current, changes);
    const { visitId = current.visitId } = changes;
    const { visit } = await this.check(context, { ...changes, visitId });
    const familyMemberId = await decideMember(familyId, this.repositories.familyMembers, {
      requested: changes.familyMemberId,
      linkedTo: visit,
      current: current.familyMemberId,
    });

    const expense = await this.unitOfWork.run(async () => {
      if (familyMemberId !== current.familyMemberId) {
        const links = { expenseIds: [id] };
        await this.repositories.attachments.moveWithLinks(familyId, links, familyMemberId);
      }
      return this.repositories.expenses.update(familyId, id, { ...changes, familyMemberId });
    });
    if (!expense) throw notFound('expense');
    return this.views.expense(familyId, expense);
  }

  /** Keeps the expense's files. */
  async delete({ familyId }: RequestContext, id: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.find(familyId, id);
      await this.repositories.attachments.detachFromExpense(familyId, id);
      await this.repositories.expenses.delete(familyId, id);
    });
  }

  private async find(familyId: string, id: string): Promise<Expense> {
    const expense = await this.repositories.expenses.findById(familyId, id);
    if (!expense) throw notFound('expense');
    return expense;
  }

  /** The rules that need the current date or other records. Drafts use them before saving. */
  async check(
    { familyId }: RequestContext,
    input: UpdateExpenseInput,
  ): Promise<{ visit: DentalVisit | null }> {
    rejectFutureDate('paymentDate', input.paymentDate, this.clock);
    const { visits, clinics } = this.repositories;
    const visit = await requireReference('visitId', input.visitId, visits, familyId);
    await requireReference('clinicId', input.clinicId, clinics, familyId);
    return { visit };
  }
}

/** Rules about two fields, of which one may already be stored. */
function checkCombination(current: Expense, changes: UpdateExpenseInput): void {
  const { amount, currency, visitId, clinicId } = { ...current, ...changes };

  if (normalizeAmount(amount ?? current.amount, currency ?? current.currency) === undefined) {
    throw validationError({ path: 'amount', code: 'INVALID_AMOUNT', message: AMOUNT_MESSAGE });
  }
  if (visitId && clinicId) {
    throw validationError({
      path: 'clinicId',
      code: 'INVALID_VALUE',
      message: CLINIC_AND_VISIT_MESSAGE,
    });
  }
}

function toFilter({ linked, ...filter }: ExpenseSummaryQuery): ExpenseFilter {
  return { ...filter, linkedToVisit: linked };
}
