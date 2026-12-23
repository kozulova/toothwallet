import { type Expense, normalizeAmount, notFound, validationError } from '@toothwallet/domain';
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
import { rejectFutureDate, requireReference } from '../support/rules.js';

export class ExpenseService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
  ) {}

  async list(
    { ownerId }: RequestContext,
    { page, pageSize, sort, ...query }: ListExpensesQuery,
  ): Promise<PageOf<ExpenseDto>> {
    const { items, totalItems } = await this.repositories.expenses.list(
      ownerId,
      toFilter(query),
      { page, pageSize },
      sort,
    );
    return { items: await this.views.expenses(ownerId, items), page, pageSize, totalItems };
  }

  /** Every total is for one currency. */
  async summarize(
    { ownerId }: RequestContext,
    query: ExpenseSummaryQuery,
  ): Promise<ExpenseSummaryDto> {
    const { expenses } = this.repositories;
    const filter = toFilter(query);

    return {
      totalsByCurrency: await expenses.totalsByCurrency(ownerId, filter),
      byCategory: await expenses.totalsByCategory(ownerId, filter),
      byMonth: toMonthlyTotals(await expenses.totalsByMonth(ownerId, filter)),
    };
  }

  async get({ ownerId }: RequestContext, id: string): Promise<ExpenseDto> {
    return this.views.expense(ownerId, await this.find(ownerId, id));
  }

  async create(context: RequestContext, input: CreateExpenseInput): Promise<ExpenseDto> {
    const { ownerId, source } = context;
    await this.check(context, input);
    const expense = await this.repositories.expenses.create(ownerId, { ...input, source });
    return this.views.expense(ownerId, expense);
  }

  async update(
    context: RequestContext,
    id: string,
    input: UpdateExpenseInput,
  ): Promise<ExpenseDto> {
    const { ownerId } = context;
    const current = await this.find(ownerId, id);
    // The visit's clinic replaces the expense's own.
    const changes = input.visitId ? { ...input, clinicId: null } : input;
    checkCombination(current, changes);
    await this.check(context, changes);

    const expense = await this.repositories.expenses.update(ownerId, id, changes);
    if (!expense) throw notFound('expense');
    return this.views.expense(ownerId, expense);
  }

  /** Keeps the expense's files. */
  async delete({ ownerId }: RequestContext, id: string): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.find(ownerId, id);
      await this.repositories.attachments.detachFromExpense(ownerId, id);
      await this.repositories.expenses.delete(ownerId, id);
    });
  }

  private async find(ownerId: string, id: string): Promise<Expense> {
    const expense = await this.repositories.expenses.findById(ownerId, id);
    if (!expense) throw notFound('expense');
    return expense;
  }

  /** The rules that need the current date or other records. Drafts use them before saving. */
  async check({ ownerId }: RequestContext, input: UpdateExpenseInput): Promise<void> {
    rejectFutureDate('paymentDate', input.paymentDate, this.clock);
    await requireReference('visitId', input.visitId, this.repositories.visits, ownerId);
    await requireReference('clinicId', input.clinicId, this.repositories.clinics, ownerId);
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
