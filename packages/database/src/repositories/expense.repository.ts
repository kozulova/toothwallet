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
    familyId: string,
    fields: ExpenseFields & { source: RecordSource },
  ): Promise<Expense> {
    const document = await validated(() =>
      this.model.create({
        ...toStored(fields),
        amount: storedAmount(fields.amount, fields.currency),
        familyId: requireId(familyId),
      }),
    );
    return toExpense(document);
  }

  async findById(familyId: string, id: string): Promise<Expense | null> {
    const document = await this.find(familyId, id);
    return document && toExpense(document);
  }

  async list(
    familyId: string,
    filter: ExpenseFilter,
    page: PageRequest,
    sort: SortOrder = 'newest',
  ): Promise<Page<Expense>> {
    const query = await this.toQuery(familyId, filter);
    const direction = sort === 'oldest' ? 1 : -1;
    const documents = await this.model
      .find(query)
      .skip(skipped(page))
      .limit(page.pageSize)
      .sort({ paymentDate: direction, _id: direction });
    const totalItems = await this.model.countDocuments(query);

    return { items: documents.map(toExpense), totalItems };
  }

  async listByVisits(familyId: string, visitIds: readonly string[]): Promise<Expense[]> {
    const documents = await this.model
      .find({ familyId: requireId(familyId), visitId: anyOf(visitIds) })
      .sort({ paymentDate: 1, _id: 1 });
    return documents.map(toExpense);
  }

  async totalsByCurrency(familyId: string, filter: ExpenseFilter): Promise<CurrencyTotal[]> {
    const match = await this.toQuery(familyId, filter);
    const totals = await this.total([{ $match: match }], {});
    return totals.map(({ total }) => total);
  }

  async totalsByMember(familyId: string, filter: ExpenseFilter) {
    const match = await this.toQuery(familyId, filter);
    const totals = await this.total([{ $match: match }], {
      familyMemberId: { $toString: '$familyMemberId' },
    });
    return totals.map(({ key, total }) => ({
      ...total,
      familyMemberId: key.familyMemberId as string,
    }));
  }

  async totalsByCategory(familyId: string, filter: ExpenseFilter) {
    const match = await this.toQuery(familyId, filter);
    const totals = await this.total([{ $match: match }], { category: '$category' });
    return totals.map(({ key, total }) => ({
      ...total,
      category: key.category as ExpenseCategory,
    }));
  }

  async totalsByMonth(familyId: string, filter: ExpenseFilter) {
    const match = await this.toQuery(familyId, filter);
    const totals = await this.total([{ $match: match }], {
      month: { $substrBytes: ['$paymentDate', 0, 'YYYY-MM'.length] },
    });
    return totals.map(({ key, total }) => ({ ...total, month: key.month as string }));
  }

  async totalsByVisit(familyId: string, visitIds: readonly string[]) {
    const totals = await this.total(
      [{ $match: { familyId: requireId(familyId), visitId: anyOf(visitIds) } }],
      { visitId: { $toString: '$visitId' } },
    );
    return totals.map(({ key, total }) => ({ ...total, visitId: key.visitId as string }));
  }

  async totalsByClinic(familyId: string, clinicIds: readonly string[]) {
    const totals = await this.total(
      [
        { $match: { familyId: requireId(familyId) } },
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
    familyId: string,
    id: string,
    changes: Partial<ExpenseFields>,
  ): Promise<Expense | null> {
    const document = await this.find(familyId, id);
    if (!document) return null;

    // The amount depends on the currency, so changing either one checks both.
    const amount = storedAmount(
      changes.amount ?? document.amount.toString(),
      changes.currency ?? document.currency,
    );
    await validated(() => document.set({ ...toStored(changes), amount }).save());
    return toExpense(document);
  }

  async moveWithVisit(familyId: string, visitId: string, familyMemberId: string): Promise<void> {
    await this.model.updateMany(
      { familyId: requireId(familyId), visitId: requireId(visitId) },
      { $set: { familyMemberId: requireId(familyMemberId) } },
    );
  }

  async detachFromVisit(familyId: string, visitId: string, clinicId: string | null): Promise<void> {
    await this.model.updateMany(
      { familyId: requireId(familyId), visitId: requireId(visitId) },
      { $set: { visitId: null, clinicId: toReference(clinicId) } },
    );
  }

  async delete(familyId: string, id: string): Promise<boolean> {
    const result = await this.model.deleteOne({ _id: parseId(id), familyId: requireId(familyId) });
    return result.deletedCount === 1;
  }

  private async find(familyId: string, id: string) {
    const _id = parseId(id);
    return _id ? this.model.findOne({ _id, familyId: requireId(familyId) }) : null;
  }

  private async toQuery(familyId: string, filter: ExpenseFilter) {
    const family = requireId(familyId);
    const { clinicId, visitId, linkedToVisit, currency, category } = filter;
    const conditions = [];

    if (visitId !== undefined) conditions.push({ visitId: requireId(visitId) });
    if (linkedToVisit !== undefined) {
      conditions.push({ visitId: linkedToVisit ? trusted({ $ne: null }) : null });
    }
    if (clinicId !== undefined) {
      const clinic = requireId(clinicId);
      const visitIds = await this.visits.distinct('_id', { familyId: family, clinicId: clinic });
      conditions.push({
        $or: [{ clinicId: clinic }, { visitId: trusted({ $in: visitIds }) }],
      });
    }

    return definedOnly({
      familyId: family,
      familyMemberId: toReference(filter.memberId),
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
    familyMemberId: toReference(fields.familyMemberId),
    visitId: toReference(fields.visitId),
    clinicId: toReference(fields.clinicId),
  });
}

function toExpense(document: ExpenseDocument): Expense {
  return {
    id: document._id.toHexString(),
    familyId: document.familyId.toHexString(),
    familyMemberId: document.familyMemberId.toHexString(),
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
