import { type Attachment, notFound, toothName } from '@toothwallet/domain';
import {
  type DentalHistoryExportDto,
  type ExpenseDto,
  type ExportQuery,
  PRODUCT,
  type VisitDetailDto,
} from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Clock } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { all } from '../support/pages.js';
import type { RecordViews } from '../support/record-views.js';

/** Collects the dental history of one person as one document. The JSON and PDF exports contain the same data. */
export class ExportService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
    private readonly clock: Clock,
  ) {}

  async dentalHistory(
    { familyId }: RequestContext,
    {
      memberId,
      from,
      to,
      includeExpenses,
      includeNotes,
    }: Omit<ExportQuery, 'format' | 'name' | 'language'>,
  ): Promise<DentalHistoryExportDto> {
    const member = await this.repositories.familyMembers.findById(familyId, memberId);
    if (!member) throw notFound('family member');
    const filter = { memberId, from, to };
    const records = await all((page) =>
      this.repositories.visits.list(familyId, filter, page, 'oldest'),
    );
    const visits = await this.views.visitDetails(familyId, records);
    const otherExpenses = includeExpenses ? await this.unlinkedExpenses(familyId, filter) : null;

    const otherFiles = otherExpenses?.length
      ? await this.repositories.attachments.listByLinks(familyId, {
          expenseIds: otherExpenses.map(({ id }) => id),
        })
      : [];

    return {
      product: PRODUCT.name,
      member: { firstName: member.firstName, lastName: member.lastName },
      exportedAt: this.clock.now().toISOString(),
      period: { from: from ?? null, to: to ?? null },
      visits: visits.map((visit) => ({
        visitDate: visit.visitDate,
        clinic: visit.clinic,
        dentist: visit.dentist,
        treatments: visit.treatments,
        notes: includeNotes ? visit.notes : null,
        expenses: includeExpenses ? visit.expenses.map(toExportedExpense) : null,
        // The name of a receipt can reveal an expense, so it is left out together with expenses.
        files: visit.attachments
          .filter(({ expenseId }) => includeExpenses || !expenseId)
          .map(toExportedFile),
      })),
      teeth: groupByTooth(visits),
      otherExpenses:
        otherExpenses?.map((expense) => ({
          ...toExportedExpense(expense),
          clinic: expense.clinic,
          files: otherFiles.filter(({ expenseId }) => expenseId === expense.id).map(toExportedFile),
        })) ?? null,
      // Exactly the expenses listed above, even if one was paid outside the period.
      totalsByCurrency:
        otherExpenses &&
        (await this.repositories.expenses.totalsByCurrency(familyId, {
          ids: [...visits.flatMap((visit) => visit.expenses), ...otherExpenses].map(({ id }) => id),
        })),
    };
  }

  private async unlinkedExpenses(
    familyId: string,
    filter: Pick<ExportQuery, 'memberId' | 'from' | 'to'>,
  ) {
    const expenses = await all((page) =>
      this.repositories.expenses.list(
        familyId,
        { ...filter, linkedToVisit: false },
        page,
        'oldest',
      ),
    );
    return this.views.expenses(familyId, expenses);
  }
}

const toExportedFile = ({ fileName, kind }: Pick<Attachment, 'fileName' | 'kind'>) => ({
  fileName,
  kind,
});

function toExportedExpense(expense: ExpenseDto) {
  const { paymentDate, amount, currency, category, description } = expense;
  return { paymentDate, amount, currency, category, description };
}

function groupByTooth(visits: readonly VisitDetailDto[]): DentalHistoryExportDto['teeth'] {
  const teeth = new Map<number, DentalHistoryExportDto['teeth'][number]['treatments']>();
  for (const { visitDate, treatments } of visits) {
    for (const { type, description, toothNumbers } of treatments) {
      for (const toothNumber of toothNumbers) {
        teeth.set(toothNumber, [
          ...(teeth.get(toothNumber) ?? []),
          { visitDate, type, description },
        ]);
      }
    }
  }
  return [...teeth]
    .sort(([a], [b]) => a - b)
    .map(([toothNumber, treatments]) => ({
      toothNumber,
      name: toothName(toothNumber),
      treatments,
    }));
}
