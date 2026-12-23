import type {
  CurrencyTotal,
  ExpenseFields,
  ExpenseFilter,
  ExpenseRepository,
  Page,
  PageRequest,
  SortOrder,
} from '@toothwallet/application';
import {
  type Expense,
  type ExpenseCategory,
  normalizeAmount,
  type RecordSource,
} from '@toothwallet/domain';
import { type Model, type PipelineStage, type QueryFilter, trusted, type Types } from 'mongoose';

import type { DentalVisitDocument, ExpenseDocument } from '../documents.js';
import {
  anyOf,
  dateRange,
  definedOnly,
  parseId,
  requireId,
  skipped,
  toIdString,
  toReference,
  validated,
} from './helpers.js';

export class MongoExpenseRepository implements ExpenseRepository {
  constructor(
    private readonly model: Model<ExpenseDocument>,
    private readonly visits: Model<DentalVisitDocument>,
  ) {}

  async create(
    ownerId: string,
    fields: ExpenseFields & { source: RecordSource },
  ): Promise<Expense> {
    const document = await validated(() =>
      this.model.create({
        ...toStored(fields),
        amount: storedAmount(fields.amount, fields.currency),
        ownerId: requireId(ownerId),
      }),
    );
    return toExpense(document);
  }

  async findById(ownerId: string, id: string): Promise<Expense | null> {
    const document = await this.find(ownerId, id);
    return document && toExpense(document);
  }

  async list(
    ownerId: string,
    filter: ExpenseFilter,
    page: PageRequest,
    sort: SortOrder = 'newest',
  ): Promise<Page<Expense>> {
    const query = await this.toQuery(ownerId, filter);
    const direction = sort === 'oldest' ? 1 : -1;
    const documents = await this.model
      .find(query)
      .skip(skipped(page))
      .limit(page.pageSize)
      .sort({ paymentDate: direction, _id: direction });
    const totalItems = await this.model.countDocuments(query);

    return { items: documents.map(toExpense), totalItems };
  }

  async listByVisits(ownerId: string, visitIds: readonly string[]): Promise<Expense[]> {
    const documents = await this.model
      .find({ ownerId: requireId(ownerId), visitId: anyOf(visitIds) })
      .sort({ paymentDate: 1, _id: 1 });
    return documents.map(toExpense);
  }

  async totalsByCurrency(ownerId: string, filter: ExpenseFilter): Promise<CurrencyTotal[]> {
    const match = await this.toQuery(ownerId, filter);
    const totals = await this.total([{ $match: match }], {});
    return totals.map(({ total }) => total);
  }

  async totalsByCategory(ownerId: string, filter: ExpenseFilter) {
    const match = await this.toQuery(ownerId, filter);
    const totals = await this.total([{ $match: match }], { category: '$category' });
    return totals.map(({ key, total }) => ({
      ...total,
      category: key.category as ExpenseCategory,
    }));
  }

  async totalsByMonth(ownerId: string, filter: ExpenseFilter) {
    const match = await this.toQuery(ownerId, filter);
    const totals = await this.total([{ $match: match }], {
      month: { $substrBytes: ['$paymentDate', 0, 'YYYY-MM'.length] },
    });
    return totals.map(({ key, total }) => ({ ...total, month: key.month as string }));
  }

  async totalsByVisit(ownerId: string, visitIds: readonly string[]) {
    const totals = await this.total(
      [{ $match: { ownerId: requireId(ownerId), visitId: anyOf(visitIds) } }],
      { visitId: { $toString: '$visitId' } },
    );
    return totals.map(({ key, total }) => ({ ...total, visitId: key.visitId as string }));
  }

  async totalsByClinic(ownerId: string, clinicIds: readonly string[]) {
    const totals = await this.total(
      [
        { $match: { ownerId: requireId(ownerId) } },
        {
          $lookup: {
            from: this.visits.collection.name,
            localField: 'visitId',
            foreignField: '_id',
            as: 'visit',
          },
        },
        // An expense has its own clinic only when it has no visit.
        { $set: { clinicId: { $ifNull: [{ $first: '$visit.clinicId' }, '$clinicId'] } } },
        { $match: { clinicId: anyOf(clinicIds) } },
      ],
      { clinicId: { $toString: '$clinicId' } },
    );
    return totals.map(({ key, total }) => ({ ...total, clinicId: key.clinicId as string }));
  }

  /**
   * The only place that adds amounts. $sum is exact for Decimal128, and the currency is always part
   * of the group, so different currencies can never be combined.
   */
  private async total(stages: PipelineStage[], groupBy: Record<string, unknown>) {
    const groups = await this.model.aggregate<{
      _id: Record<string, unknown> & { currency: string };
      total: Types.Decimal128;
      count: number;
    }>([
      ...stages,
      {
        $group: {
          _id: { currency: '$currency', ...groupBy },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return groups.map(({ _id: { currency, ...key }, total, count }) => ({
      key,
      total: { currency, total: total.toString(), count } satisfies CurrencyTotal,
    }));
  }

  async update(
    ownerId: string,
    id: string,
    changes: Partial<ExpenseFields>,
  ): Promise<Expense | null> {
    const document = await this.find(ownerId, id);
    if (!document) return null;

    // The amount depends on the currency, so changing either one checks both.
    const amount = storedAmount(
      changes.amount ?? document.amount.toString(),
      changes.currency ?? document.currency,
    );
    await validated(() => document.set({ ...toStored(changes), amount }).save());
    return toExpense(document);
  }

  async detachFromVisit(ownerId: string, visitId: string, clinicId: string | null): Promise<void> {
    await this.model.updateMany(
      { ownerId: requireId(ownerId), visitId: requireId(visitId) },
      { $set: { visitId: null, clinicId: toReference(clinicId) } },
    );
  }

  async delete(ownerId: string, id: string): Promise<boolean> {
    const result = await this.model.deleteOne({ _id: parseId(id), ownerId: requireId(ownerId) });
    return result.deletedCount === 1;
  }

  private async find(ownerId: string, id: string) {
    const _id = parseId(id);
    return _id ? this.model.findOne({ _id, ownerId: requireId(ownerId) }) : null;
  }

  private async toQuery(ownerId: string, filter: ExpenseFilter) {
    const owner = requireId(ownerId);
    const { clinicId, visitId, linkedToVisit, currency, category } = filter;
    const conditions = [];

    if (visitId !== undefined) conditions.push({ visitId: requireId(visitId) });
    if (linkedToVisit !== undefined) {
      conditions.push({ visitId: linkedToVisit ? trusted({ $ne: null }) : null });
    }
    if (clinicId !== undefined) {
      const clinic = requireId(clinicId);
      const visitIds = await this.visits.distinct('_id', { ownerId: owner, clinicId: clinic });
      conditions.push({
        $or: [{ clinicId: clinic }, { visitId: trusted({ $in: visitIds }) }],
      });
    }

    return definedOnly({
      ownerId: owner,
      _id: filter.ids && anyOf(filter.ids),
      paymentDate: dateRange(filter),
      currency: currency && String(currency),
      category: category && String(category),
      $and: conditions.length > 0 ? conditions : undefined,
    }) as QueryFilter<ExpenseDocument>;
  }
}

/** An invalid amount is passed on unchanged, so that the schema reports it. */
function storedAmount(amount: string, currency: string): string {
  return normalizeAmount(amount, currency) ?? amount;
}

function toStored(fields: Partial<ExpenseFields>) {
  return definedOnly({
    ...fields,
    visitId: toReference(fields.visitId),
    clinicId: toReference(fields.clinicId),
  });
}

function toExpense(document: ExpenseDocument): Expense {
  return {
    id: document._id.toHexString(),
    ownerId: document.ownerId.toHexString(),
    visitId: toIdString(document.visitId),
    clinicId: toIdString(document.clinicId),
    paymentDate: document.paymentDate,
    amount: document.amount.toString(),
    currency: document.currency,
    category: document.category,
    description: document.description,
    source: document.source,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
