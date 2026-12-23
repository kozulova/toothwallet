import type {
  DentistUsage,
  Page,
  PageRequest,
  SortOrder,
  ToothUsage,
  TreatmentFields,
  VisitFields,
  VisitFilter,
  VisitRepository,
} from '@toothwallet/application';
import type { DentalVisit, RecordSource } from '@toothwallet/domain';
import { type Model, type QueryFilter, trusted, type Types } from 'mongoose';

import type { DentalVisitDocument } from '../documents.js';
import {
  anyOf,
  dateRange,
  definedOnly,
  escapeRegex,
  parseId,
  requireId,
  skipped,
  toIdString,
  toReference,
  validated,
} from './helpers.js';

export class MongoVisitRepository implements VisitRepository {
  constructor(private readonly model: Model<DentalVisitDocument>) {}

  async create(
    ownerId: string,
    fields: VisitFields & { source: RecordSource },
  ): Promise<DentalVisit> {
    const document = await validated(() =>
      this.model.create({ ...toStored(fields), ownerId: requireId(ownerId) }),
    );
    return toVisit(document);
  }

  async findById(ownerId: string, id: string): Promise<DentalVisit | null> {
    const document = await this.find(ownerId, id);
    return document && toVisit(document);
  }

  async findByIds(ownerId: string, ids: readonly string[]): Promise<DentalVisit[]> {
    const documents = await this.model.find({ _id: anyOf(ids), ownerId: requireId(ownerId) });
    return documents.map(toVisit);
  }

  async list(
    ownerId: string,
    filter: VisitFilter,
    page: PageRequest,
    sort: SortOrder = 'newest',
  ): Promise<Page<DentalVisit>> {
    const query = toQuery(ownerId, filter);
    const direction = sort === 'oldest' ? 1 : -1;
    const documents = await this.model
      .find(query)
      .skip(skipped(page))
      .limit(page.pageSize)
      .sort({ visitDate: direction, _id: direction });
    const totalItems = await this.model.countDocuments(query);

    return { items: documents.map(toVisit), totalItems };
  }

  async countByClinic(ownerId: string, clinicIds: readonly string[]): Promise<Map<string, number>> {
    const counts = await this.model.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { ownerId: requireId(ownerId), clinicId: anyOf(clinicIds) } },
      { $group: { _id: '$clinicId', count: { $sum: 1 } } },
    ]);
    return new Map(counts.map(({ _id, count }) => [_id.toHexString(), count]));
  }

  async dentists(
    ownerId: string,
    search: string | undefined,
    limit: number,
  ): Promise<DentistUsage[]> {
    const names = search
      ? { $regex: escapeRegex(String(search)), $options: 'i' }
      : { $type: 'string' };

    return this.model.aggregate<DentistUsage>([
      { $match: { ownerId: requireId(ownerId), 'dentist.name': names } },
      { $sort: { visitDate: -1, _id: -1 } },
      {
        $group: {
          _id: '$dentist.name',
          specialties: { $push: '$dentist.specialty' },
          visitCount: { $sum: 1 },
        },
      },
      { $sort: { visitCount: -1, _id: 1 } },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          name: '$_id',
          // The latest one that was filled in
          specialty: {
            $ifNull: [
              { $first: { $filter: { input: '$specialties', cond: { $ne: ['$$this', null] } } } },
              null,
            ],
          },
          visitCount: 1,
        },
      },
    ]);
  }

  async toothUsage(ownerId: string): Promise<ToothUsage[]> {
    return this.model.aggregate<ToothUsage>([
      { $match: { ownerId: requireId(ownerId) } },
      { $unwind: '$treatments' },
      { $unwind: '$treatments.toothNumbers' },
      {
        $group: {
          _id: '$treatments.toothNumbers',
          treatmentCount: { $sum: 1 },
          lastTreatedOn: { $max: '$visitDate' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, toothNumber: '$_id', treatmentCount: 1, lastTreatedOn: 1 } },
    ]);
  }

  async update(
    ownerId: string,
    id: string,
    changes: Partial<VisitFields>,
  ): Promise<DentalVisit | null> {
    const document = await this.find(ownerId, id);
    if (!document) return null;

    await validated(() => document.set(toStored(changes)).save());
    return toVisit(document);
  }

  async delete(ownerId: string, id: string): Promise<boolean> {
    const result = await this.model.deleteOne({ _id: parseId(id), ownerId: requireId(ownerId) });
    return result.deletedCount === 1;
  }

  private async find(ownerId: string, id: string) {
    const _id = parseId(id);
    return _id ? this.model.findOne({ _id, ownerId: requireId(ownerId) }) : null;
  }
}

function toQuery(ownerId: string, filter: VisitFilter) {
  const { clinicId, treatmentType, toothNumber } = filter;
  const treatment = definedOnly({
    type: treatmentType && String(treatmentType),
    toothNumbers: toothNumber && Number(toothNumber),
  });

  return definedOnly({
    ownerId: requireId(ownerId),
    visitDate: dateRange(filter),
    clinicId: toReference(clinicId),
    treatments: Object.keys(treatment).length > 0 ? trusted({ $elemMatch: treatment }) : undefined,
  }) as QueryFilter<DentalVisitDocument>;
}

function toStored(fields: Partial<VisitFields>) {
  return definedOnly({
    ...fields,
    clinicId: toReference(fields.clinicId),
    treatments: fields.treatments?.map(({ id, ...treatment }: TreatmentFields) => ({
      ...treatment,
      ...(id !== undefined && { _id: requireId(id) }),
    })),
  });
}

function toVisit(document: DentalVisitDocument): DentalVisit {
  return {
    id: document._id.toHexString(),
    ownerId: document.ownerId.toHexString(),
    visitDate: document.visitDate,
    clinicId: toIdString(document.clinicId),
    dentist: document.dentist && {
      name: document.dentist.name,
      specialty: document.dentist.specialty,
    },
    treatments: document.treatments.map((treatment) => ({
      id: treatment._id.toHexString(),
      type: treatment.type,
      description: treatment.description,
      toothNumbers: [...treatment.toothNumbers],
      toothSystem: treatment.toothSystem,
    })),
    notes: document.notes,
    source: document.source,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
