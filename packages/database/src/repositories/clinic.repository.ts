import type {
  ClinicFields,
  ClinicFilter,
  ClinicRepository,
  Page,
  PageRequest,
} from '@toothwallet/application';
import type { Clinic, RecordSource } from '@toothwallet/domain';
import { type Model, trusted } from 'mongoose';

import type { ClinicDocument } from '../documents.js';
import { NAME_ORDER } from '../schemas/fields.js';
import {
  anyOf,
  definedOnly,
  escapeRegex,
  parseId,
  requireId,
  skipped,
  validated,
} from './helpers.js';

export class MongoClinicRepository implements ClinicRepository {
  constructor(private readonly model: Model<ClinicDocument>) {}

  async create(ownerId: string, fields: ClinicFields & { source: RecordSource }): Promise<Clinic> {
    const document = await validated(() =>
      this.model.create({ ...fields, ownerId: requireId(ownerId) }),
    );
    return toClinic(document);
  }

  async findById(ownerId: string, id: string): Promise<Clinic | null> {
    const document = await this.find(ownerId, id);
    return document && toClinic(document);
  }

  async findByIds(ownerId: string, ids: readonly string[]): Promise<Clinic[]> {
    const documents = await this.model.find({ _id: anyOf(ids), ownerId: requireId(ownerId) });
    return documents.map(toClinic);
  }

  async list(ownerId: string, { search }: ClinicFilter, page: PageRequest): Promise<Page<Clinic>> {
    const filter = {
      ownerId: requireId(ownerId),
      ...(search !== undefined && {
        name: trusted({ $regex: escapeRegex(String(search)), $options: 'i' }),
      }),
    };
    const documents = await this.model
      .find(filter)
      .skip(skipped(page))
      .limit(page.pageSize)
      .sort({ name: 1, _id: 1 })
      .collation(NAME_ORDER);
    const totalItems = await this.model.countDocuments(filter);

    return { items: documents.map(toClinic), totalItems };
  }

  async update(
    ownerId: string,
    id: string,
    changes: Partial<ClinicFields>,
  ): Promise<Clinic | null> {
    const document = await this.find(ownerId, id);
    if (!document) return null;

    await validated(() => document.set(definedOnly(changes)).save());
    return toClinic(document);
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

function toClinic(document: ClinicDocument): Clinic {
  return {
    id: document._id.toHexString(),
    ownerId: document.ownerId.toHexString(),
    name: document.name,
    address: document.address,
    phone: document.phone,
    notes: document.notes,
    source: document.source,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}
