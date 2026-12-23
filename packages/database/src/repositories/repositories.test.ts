import type { ExpenseFields, Repositories } from '@toothwallet/application';
import { DomainError } from '@toothwallet/domain';
import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { Database } from '../database.js';
import { seedSampleData } from '../seed.js';
import {
  OTHER_OWNER,
  OWNER,
  startTestDatabase,
  UNKNOWN_ID,
} from '../test-database.test-support.js';

const PAGE = { page: 1, pageSize: 20 };
const WEB = { source: 'web' } as const;

const expense: ExpenseFields & typeof WEB = {
  paymentDate: '2026-12-01',
  amount: '10.00',
  currency: 'EUR',
  category: 'crown',
  ...WEB,
};
const file = {
  kind: 'xray',
  visitId: null,
  expenseId: null,
  fileName: 'scan.png',
  mimeType: 'image/png',
  size: 10,
  storageKey: 'key',
} as const;

describe('repositories', () => {
  let database: Database;
  let stop: () => Promise<void>;
  let repositories: Repositories;

  beforeAll(async () => {
    ({ database, stop } = await startTestDatabase());
    ({ repositories } = database);
  });
  afterAll(() => stop?.());
  beforeEach(async () => {
    await database.deleteAllRecords(OWNER);
    await database.deleteAllRecords(OTHER_OWNER);
  });

  describe('collections', () => {
    it('have the documented names and indexes, including TTL', async () => {
      const db = database.models.Clinic.db.db!;
      const names = (await db.listCollections().toArray()).map(({ name }) => name).sort();
      expect(names).toEqual([
        'agent_audit_logs',
        'agent_drafts',
        'attachments',
        'clinics',
        'dental_visits',
        'expenses',
      ]);

      const draftIndexes = await db.collection('agent_drafts').indexes();
      expect(draftIndexes).toContainEqual(
        expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
      );
    });
  });

  describe('BR-5: ownership', () => {
    it("never reads, changes or deletes another owner's records", async () => {
      const { clinics, visits, expenses, attachments, agentDrafts } = repositories;
      const later = new Date(Date.now() + 60_000);
      const clinic = await clinics.create(OWNER, { name: 'Mine', ...WEB });
      const visit = await visits.create(OWNER, { visitDate: '2026-12-01', ...WEB });
      const paid = await expenses.create(OWNER, { ...expense, visitId: visit.id });
      const scan = await attachments.create(OWNER, { ...file, visitId: visit.id });
      const draft = await agentDrafts.create(OWNER, {
        operationType: 'create_visit',
        payload: {},
        missingFields: [],
        expiresAt: later,
      });

      expect(await clinics.findById(OTHER_OWNER, clinic.id)).toBeNull();
      expect(await clinics.update(OTHER_OWNER, clinic.id, { name: 'Taken' })).toBeNull();
      expect(await clinics.delete(OTHER_OWNER, clinic.id)).toBe(false);
      expect(await visits.findById(OTHER_OWNER, visit.id)).toBeNull();
      expect(await visits.update(OTHER_OWNER, visit.id, { notes: 'x' })).toBeNull();
      expect(await visits.delete(OTHER_OWNER, visit.id)).toBe(false);
      expect(await expenses.findById(OTHER_OWNER, paid.id)).toBeNull();
      expect(await expenses.update(OTHER_OWNER, paid.id, { amount: '1' })).toBeNull();
      expect(await expenses.delete(OTHER_OWNER, paid.id)).toBe(false);
      await expenses.detachFromVisit(OTHER_OWNER, visit.id, null);
      expect(await expenses.totalsByCurrency(OTHER_OWNER, {})).toEqual([]);
      expect(await attachments.findById(OTHER_OWNER, scan.id)).toBeNull();
      expect(await attachments.update(OTHER_OWNER, scan.id, { kind: 'photo' })).toBeNull();
      await attachments.detachFromVisit(OTHER_OWNER, visit.id);
      expect(await attachments.delete(OTHER_OWNER, scan.id)).toBe(false);
      expect(await agentDrafts.findById(OTHER_OWNER, draft.id)).toBeNull();
      expect(await agentDrafts.confirm(OTHER_OWNER, draft.id, new Date(), later)).toBeNull();
      expect(await agentDrafts.cancel(OTHER_OWNER, draft.id, later)).toBeNull();
      for (const repository of [clinics, visits, expenses, attachments]) {
        expect((await repository.list(OTHER_OWNER, {}, PAGE)).totalItems).toBe(0);
      }

      expect(await clinics.findById(OWNER, clinic.id)).toEqual(clinic);
      expect(await visits.findById(OWNER, visit.id)).toEqual(visit);
      expect(await expenses.findById(OWNER, paid.id)).toEqual(paid);
      expect(await attachments.findById(OWNER, scan.id)).toEqual(scan);
      expect(await agentDrafts.findById(OWNER, draft.id)).toEqual(draft);
    });
  });

  describe('clinics', () => {
    it('creates, updates and deletes', async () => {
      const { clinics } = repositories;
      const clinic = await clinics.create(OWNER, {
        name: ' Smile ',
        phone: '1',
        notes: '',
        ...WEB,
      });
      expect(clinic).toMatchObject({ name: 'Smile', phone: '1', address: null, notes: null });

      const updated = await clinics.update(OWNER, clinic.id, { phone: null, name: undefined });
      expect(updated).toMatchObject({ name: 'Smile', phone: null });

      expect(await clinics.delete(OWNER, clinic.id)).toBe(true);
      expect(await clinics.findById(OWNER, clinic.id)).toBeNull();
    });

    it('counts an emoji as one character, like the API', async () => {
      const name = '🦷'.repeat(120);
      expect((await repositories.clinics.create(OWNER, { name, ...WEB })).name).toBe(name);
      await expect(
        repositories.clinics.create(OWNER, { name: `${name}🦷`, ...WEB }),
      ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    });

    it('sorts by name and searches for literal text', async () => {
      const { clinics } = repositories;
      for (const name of ['beta', 'Alpha', 'C.D (Smile)']) {
        await clinics.create(OWNER, { name, ...WEB });
      }
      const names = async (search?: string) =>
        (await clinics.list(OWNER, search === undefined ? {} : { search }, PAGE)).items.map(
          ({ name }) => name,
        );

      expect(await names()).toEqual(['Alpha', 'beta', 'C.D (Smile)']);
      expect(await names('d (smile')).toEqual(['C.D (Smile)']);
      expect(await names('.*')).toEqual([]);
    });
  });

  describe('visits', () => {
    it('keeps treatment IDs that are sent back, and replaces the rest', async () => {
      const { visits } = repositories;
      const visit = await visits.create(OWNER, {
        visitDate: '2026-12-01',
        dentist: { name: 'Dr. Sample' },
        treatments: [{ type: 'crown', toothNumbers: [16] }, { type: 'cleaning' }],
        ...WEB,
      });
      const [crown] = visit.treatments;

      const updated = await visits.update(OWNER, visit.id, {
        treatments: [
          { id: crown!.id, type: 'crown', toothNumbers: [17] },
          { type: 'filling', toothNumbers: [36] },
        ],
      });

      expect(updated?.treatments.map(({ type }) => type)).toEqual(['crown', 'filling']);
      expect(updated?.treatments[0]).toMatchObject({ id: crown!.id, toothNumbers: [17] });
      expect(updated?.dentist).toEqual({ name: 'Dr. Sample', specialty: null });
      expect(await visits.findById(OWNER, visit.id)).toEqual(updated);
    });

    it('VIS-8: filters, sorts and pages', async () => {
      const { clinics, visits } = repositories;
      const clinic = await clinics.create(OWNER, { name: 'A', ...WEB });
      const create = (visitDate: string, fields: object = {}) =>
        visits.create(OWNER, { visitDate, ...fields, ...WEB });
      await create('2026-01-10', { clinicId: clinic.id });
      await create('2026-03-10', {
        treatments: [
          { type: 'crown', toothNumbers: [16] },
          { type: 'filling', toothNumbers: [36] },
        ],
      });
      await create('2026-02-10', { treatments: [{ type: 'filling', toothNumbers: [16] }] });

      const dates = async (filter: object, page = PAGE) =>
        (await visits.list(OWNER, filter, page)).items.map(({ visitDate }) => visitDate);

      expect(await dates({})).toEqual(['2026-03-10', '2026-02-10', '2026-01-10']);
      expect(await dates({}, { page: 2, pageSize: 2 })).toEqual(['2026-01-10']);
      expect(await dates({ from: '2026-01-10', to: '2026-02-10' })).toHaveLength(2);
      expect(await dates({ clinicId: clinic.id })).toEqual(['2026-01-10']);
      expect(await dates({ toothNumber: 16 })).toEqual(['2026-03-10', '2026-02-10']);
      expect(await dates({ treatmentType: 'filling' })).toEqual(['2026-03-10', '2026-02-10']);
      // Both must be true of the same treatment.
      expect(await dates({ treatmentType: 'filling', toothNumber: 16 })).toEqual(['2026-02-10']);
    });
  });

  describe('expenses', () => {
    it('BR-1: stores Decimal128 and returns the exact amount', async () => {
      const { expenses } = repositories;
      const created = await expenses.create(OWNER, { ...expense, amount: '999999999999.9' });
      expect(created.amount).toBe('999999999999.90');

      const raw = await database.models.Expense.collection.findOne({
        _id: new Types.ObjectId(created.id),
      });
      expect(raw?.amount).toBeInstanceOf(Types.Decimal128);
      expect(String(raw?.amount)).toBe('999999999999.90');
      expect(raw?.createdAt).toBeInstanceOf(Date);
      expect(raw?.paymentDate).toBe('2026-12-01');
    });

    it('EXP-7: totals are exact and never combine currencies', async () => {
      const { expenses } = repositories;
      const add = (amount: string, currency: string) =>
        expenses.create(OWNER, { ...expense, amount, currency });
      for (let i = 0; i < 10; i += 1) await add('0.10', 'EUR');
      await add('0.20', 'EUR');
      await add('1200', 'JPY');
      await add('0.125', 'KWD');
      await add('2', 'KWD');

      expect(await expenses.totalsByCurrency(OWNER, {})).toEqual([
        { currency: 'EUR', total: '1.20', count: 11 },
        { currency: 'JPY', total: '1200', count: 1 },
        { currency: 'KWD', total: '2.125', count: 2 },
      ]);
      expect(await expenses.totalsByCurrency(OWNER, { currency: 'JPY' })).toHaveLength(1);
    });

    it('checks the stored amount when only the currency changes', async () => {
      const { expenses } = repositories;
      const { id } = await expenses.create(OWNER, { ...expense, amount: '10.55' });

      await expect(expenses.update(OWNER, id, { currency: 'JPY' })).rejects.toMatchObject({
        fieldErrors: [{ path: 'amount' }],
      });
      expect(await expenses.update(OWNER, id, { currency: 'KWD' })).toMatchObject({
        amount: '10.550',
        currency: 'KWD',
      });
    });

    it('EXP-5: filters by clinic directly and through the visit', async () => {
      const { clinics, visits, expenses } = repositories;
      const clinic = await clinics.create(OWNER, { name: 'A', ...WEB });
      const visit = await visits.create(OWNER, {
        visitDate: '2026-12-01',
        clinicId: clinic.id,
        ...WEB,
      });
      await expenses.create(OWNER, { ...expense, amount: '1', visitId: visit.id });
      await expenses.create(OWNER, { ...expense, amount: '2', clinicId: clinic.id });
      await expenses.create(OWNER, { ...expense, amount: '4', paymentDate: '2025-01-01' });

      const total = async (filter: object) =>
        (await expenses.totalsByCurrency(OWNER, filter))[0]?.total;

      expect(await total({ clinicId: clinic.id })).toBe('3.00');
      expect(await total({ visitId: visit.id })).toBe('1.00');
      expect(await total({ linkedToVisit: true })).toBe('1.00');
      expect(await total({ linkedToVisit: false })).toBe('6.00');
      expect(await total({ clinicId: clinic.id, linkedToVisit: false })).toBe('2.00');
      expect(await total({ to: '2025-12-31' })).toBe('4.00');
      expect(await total({ category: 'filling' })).toBeUndefined();
    });

    it("DEL-1: keeps the visit's clinic when detached from a visit", async () => {
      const { expenses } = repositories;
      const { id } = await expenses.create(OWNER, { ...expense, visitId: UNKNOWN_ID });
      const clinicId = 'aaaaaaaaaaaaaaaaaaaaaaaa';

      await expenses.detachFromVisit(OWNER, UNKNOWN_ID, clinicId);

      expect(await expenses.findById(OWNER, id)).toMatchObject({ visitId: null, clinicId });
    });
  });

  describe('attachments', () => {
    it('never lets two records share a file', async () => {
      const { attachments } = repositories;
      await attachments.create(OWNER, file);

      await expect(attachments.create(OWNER, file)).rejects.toThrow(/duplicate key/);
    });

    it('filters by link and detaches', async () => {
      const { attachments } = repositories;
      const scan = await attachments.create(OWNER, { ...file, visitId: UNKNOWN_ID });
      const receipt = await attachments.create(OWNER, {
        ...file,
        storageKey: 'key-2',
        kind: 'receipt',
        expenseId: UNKNOWN_ID,
      });
      const list = async (filter: object) =>
        (await attachments.list(OWNER, filter, PAGE)).items.map(({ id }) => id);

      expect(await list({ visitId: UNKNOWN_ID })).toEqual([scan.id]);
      expect(await list({ kind: 'receipt' })).toEqual([receipt.id]);

      await attachments.detachFromVisit(OWNER, UNKNOWN_ID);
      await attachments.detachFromExpense(OWNER, UNKNOWN_ID);
      expect(await list({ visitId: UNKNOWN_ID })).toEqual([]);
      expect(await list({ expenseId: UNKNOWN_ID })).toEqual([]);
      expect(await list({})).toHaveLength(2);
    });
  });

  describe('agent drafts', () => {
    const now = new Date();
    const soon = new Date(now.getTime() + 60 * 60 * 1000);
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const create = (fields: object = {}) =>
      repositories.agentDrafts.create(OWNER, {
        operationType: 'create_visit',
        payload: { visitDate: '2026-12-01', empty: {} },
        missingFields: [],
        expiresAt: soon,
        ...fields,
      });

    it('keeps the payload exactly as prepared', async () => {
      const { id } = await create();

      const draft = await repositories.agentDrafts.findById(OWNER, id);

      expect(draft?.payload).toEqual({ visitDate: '2026-12-01', empty: {} });
      expect(draft).toMatchObject({ status: 'pending', agentConnectionId: null, result: null });
    });

    it('MCP-6: only one of two simultaneous confirmations succeeds', async () => {
      const { agentDrafts } = repositories;
      const { id } = await create();

      const results = await Promise.all([
        agentDrafts.confirm(OWNER, id, now, tomorrow),
        agentDrafts.confirm(OWNER, id, now, tomorrow),
      ]);

      expect(results.filter(Boolean)).toHaveLength(1);
      const result = { clinicId: null, visitId: UNKNOWN_ID, expenseIds: [UNKNOWN_ID] };
      await agentDrafts.setResult(OWNER, id, result);
      expect(await agentDrafts.findById(OWNER, id)).toMatchObject({
        status: 'confirmed',
        expiresAt: tomorrow,
        result,
      });
    });

    it('does not confirm an expired, incomplete or cancelled draft', async () => {
      const { agentDrafts } = repositories;
      const expired = await create({ expiresAt: now });
      const incomplete = await create({ missingFields: ['visitDate'] });
      const cancelled = await create();
      await agentDrafts.cancel(OWNER, cancelled.id, tomorrow);

      for (const { id } of [expired, incomplete, cancelled]) {
        expect(await agentDrafts.confirm(OWNER, id, now, tomorrow)).toBeNull();
      }
      expect(await agentDrafts.cancel(OWNER, cancelled.id, tomorrow)).toBeNull();
    });
  });

  describe('agent audit logs', () => {
    it('stores a reference and no record contents', async () => {
      const timestamp = new Date();
      await repositories.agentAuditLogs.append(OWNER, {
        action: 'confirm',
        resourceType: 'dental_visit',
        resourceId: UNKNOWN_ID,
        operationStatus: 'succeeded',
        timestamp,
      });

      const [entry] = await database.models.AgentAuditLog.find({}).lean();
      expect(Object.keys(entry!).sort()).toEqual([
        '_id',
        'action',
        'operationStatus',
        'ownerId',
        'resourceId',
        'resourceType',
        'timestamp',
      ]);
      expect(entry?.timestamp).toEqual(timestamp);
    });
  });

  describe('invalid input', () => {
    it('reports the field but never the value', async () => {
      const secret = 'private text '.repeat(500);
      const error = await repositories.visits
        .create(OWNER, { visitDate: 'someday', notes: secret, ...WEB })
        .catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(DomainError);
      expect(error).toMatchObject({ code: 'VALIDATION_ERROR' });
      const text = JSON.stringify((error as DomainError).fieldErrors);
      expect(text).toMatch(/visitDate/);
      expect(text).toMatch(/notes/);
      expect(text).not.toMatch(/someday|private/);
    });

    it('treats a malformed or unknown ID as a missing record', async () => {
      for (const id of ['', 'abc', 'twelve chars', UNKNOWN_ID, { $ne: null } as never]) {
        expect(await repositories.visits.findById(OWNER, id)).toBeNull();
        expect(await repositories.clinics.delete(OWNER, id)).toBe(false);
      }
    });

    it('never treats a filter value as a query operator', async () => {
      const { clinics, expenses, visits } = repositories;
      await clinics.create(OWNER, { name: 'A', ...WEB });
      await expenses.create(OWNER, expense);
      await visits.create(OWNER, { visitDate: '2026-12-01', ...WEB });
      const operator = { $ne: null } as never;

      expect((await expenses.list(OWNER, { currency: operator }, PAGE)).totalItems).toBe(0);
      expect((await expenses.list(OWNER, { category: operator }, PAGE)).totalItems).toBe(0);
      expect((await visits.list(OWNER, { to: operator }, PAGE)).totalItems).toBe(1); // "[object Object]"
      await expect(visits.list(OWNER, { clinicId: operator }, PAGE)).rejects.toThrow(DomainError);
      await expect(database.models.Clinic.find({ name: operator })).rejects.toThrow();
    });
  });

  describe('sample data', () => {
    it('is valid, covers three currencies and has a known total', async () => {
      const added = await seedSampleData(repositories, OWNER, new Date('2026-12-23T00:00:00Z'));

      expect(added).toEqual({ clinics: 3, visits: 8, expenses: 11 });
      expect(await repositories.expenses.totalsByCurrency(OWNER, {})).toEqual([
        { currency: 'EUR', total: '565.00', count: 5 },
        { currency: 'JPY', total: '5500', count: 1 },
        { currency: 'USD', total: '1649.75', count: 5 },
      ]);
      expect(await database.hasRecords(OWNER)).toBe(true);
      expect(await database.hasRecords(OTHER_OWNER)).toBe(false);
    });
  });
});
