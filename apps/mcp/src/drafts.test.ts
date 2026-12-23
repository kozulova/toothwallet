import { createServices, type RequestContext, type Services } from '@toothwallet/application';
import { Database } from '@toothwallet/database';
import type { DraftOperation } from '@toothwallet/domain';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const context: RequestContext = { ownerId: '000000000000000000000001', source: 'mcp' };
const NOW = new Date('2026-12-23T12:00:00Z');
const MINUTE = 60_000;
const UNKNOWN_ID = 'ffffffffffffffffffffffff';
const VISIT: DraftOperation[] = ['create_visit', 'create_clinic'];
const EXPENSE: DraftOperation[] = ['create_expense'];

const visit = {
  visitDate: '2026-12-22',
  treatments: [{ type: 'root_canal', toothNumbers: [26], toothSystem: 'FDI' }],
};
const expense = {
  amount: '250',
  currency: 'USD',
  category: 'root_canal',
  paymentDate: '2026-12-22',
};

describe('DraftService', () => {
  let replicaSet: MongoMemoryReplSet;
  let database: Database;
  let services: Services;
  let now: Date;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    database = new Database({ uri: replicaSet.getUri('toothwallet-test') });
    await database.open();
    await database.syncIndexes();
    services = createServices({ database, clock: { now: () => now } });
  });
  afterAll(async () => {
    await database?.close();
    await replicaSet?.stop();
  });
  beforeEach(async () => {
    now = NOW;
    await database.deleteAllRecords(context.ownerId);
  });

  const drafts = () => services.drafts;

  /** Everything that an agent could have saved. */
  async function saved() {
    const { visitCount, clinicCount, recentExpenses } = await services.dashboard.get(context);
    return { visits: visitCount, clinics: clinicCount, expenses: recentExpenses.length };
  }
  const NOTHING = { visits: 0, clinics: 0, expenses: 0 };

  const codeOf = async (promise: Promise<unknown>) =>
    promise.then(
      () => 'no error',
      (error: { code?: string; fieldErrors?: { path: string; code: string }[] }) =>
        error.fieldErrors?.length
          ? error.fieldErrors.map(({ path, code }) => `${path} ${code}`)
          : (error.code ?? String(error)),
    );

  describe('preparing', () => {
    it('MCP-3: saves nothing and shows exactly what would be saved', async () => {
      const draft = await drafts().prepareVisit(context, {
        ...visit,
        newClinic: { name: ' Example Dental Clinic ' },
        expenses: [{ amount: '250', currency: 'USD', category: 'root_canal' }],
      });

      expect(draft).toMatchObject({
        status: 'pending',
        expiresAt: '2026-12-23T13:00:00.000Z',
        missingFields: [],
        warnings: [],
        preview: {
          clinic: { id: null, name: 'Example Dental Clinic', isNew: true },
          treatments: [
            { type: 'root_canal', teeth: [{ toothNumber: 26, name: 'upper left first molar' }] },
          ],
          expenses: [{ paymentDate: '2026-12-22', amount: '250.00', currency: 'USD' }],
        },
      });
      expect(await saved()).toEqual(NOTHING);
    });

    it('lists missing fields, treats null and empty text as missing, and invents nothing', async () => {
      const prepared = await drafts().prepareVisit(context, {
        visitDate: null,
        clinicName: ' ',
        treatments: [{ description: 'Something' }, { type: 'other' }],
        expenses: [{ amount: '250', category: null }],
      });

      expect(prepared.missingFields).toEqual([
        'visitDate',
        'treatments.0.type',
        'treatments.1.description',
        'expenses.0.currency',
        'expenses.0.category',
      ]);
      expect(prepared.preview).toMatchObject({ visitDate: null, clinic: null, dentist: null });
      expect(await codeOf(drafts().confirm(context, prepared.draftId, VISIT))).toBe(
        'DRAFT_INCOMPLETE',
      );
      expect(await saved()).toEqual(NOTHING);
    });

    it('accepts a treatment without a known tooth', async () => {
      const draft = await drafts().prepareVisit(context, {
        visitDate: '2026-12-22',
        treatments: [{ type: 'root_canal' }],
      });

      expect(draft).toMatchObject({ missingFields: [], preview: { treatments: [{ teeth: [] }] } });
    });

    it.each([
      ['a range instead of an amount', { amount: '300-350' }, ['amount INVALID_AMOUNT']],
      ['a guess', { ...expense, amount: 'around 300' }, ['amount INVALID_AMOUNT']],
      ['a number, which could lose digits', { ...expense, amount: 250 }, ['amount INVALID_FORMAT']],
      ['too many decimals', { amount: '1.5', currency: 'JPY' }, ['amount INVALID_AMOUNT']],
      ['an unknown currency', { ...expense, currency: 'dollars' }, ['currency INVALID_CURRENCY']],
      ['a future date', { ...expense, paymentDate: '2026-12-25' }, ['paymentDate DATE_IN_FUTURE']],
      ['an unknown visit', { ...expense, visitId: UNKNOWN_ID }, ['visitId NOT_FOUND']],
      ['an unknown field', { ...expense, confirmed: true }, ['confirmed INVALID_VALUE']],
    ])('refuses %s', async (_, input, problems) => {
      expect(await codeOf(drafts().prepareExpense(context, input))).toEqual(problems);
    });

    it('checks the payments and teeth of a visit too', async () => {
      const wrong = {
        ...visit,
        treatments: [{ type: 'crown', toothNumbers: [19] }],
        expenses: [{ ...expense, amount: '1,200.00' }],
      };
      expect(await codeOf(drafts().prepareVisit(context, wrong))).toEqual([
        'treatments.0.toothNumbers.0 INVALID_TOOTH',
        'expenses.0.amount INVALID_AMOUNT',
      ]);
      const late = { ...visit, expenses: [{ ...expense, paymentDate: '2027-01-01' }] };
      expect(await codeOf(drafts().prepareVisit(context, late))).toEqual([
        'expenses.0.paymentDate DATE_IN_FUTURE',
      ]);
    });

    describe('with the name of a clinic', () => {
      it('finds it whatever its spelling', async () => {
        const { id } = await services.clinics.create(context, { name: 'SmileClinic' });
        const { preview } = await drafts().prepareVisit(context, {
          ...visit,
          clinicName: 'smile clinic',
        });
        expect(preview).toMatchObject({ clinic: { id, name: 'SmileClinic', isNew: false } });
      });

      it('never creates or guesses one', async () => {
        const { id } = await services.clinics.create(context, { name: 'Smile Clinic Berlin' });
        const draft = await drafts().prepareVisit(context, {
          ...visit,
          clinicName: 'Smile Clinic',
        });

        expect(draft).toMatchObject({
          missingFields: ['clinicId'],
          warnings: [{ code: 'CLINIC_NOT_FOUND', related: [{ id, name: 'Smile Clinic Berlin' }] }],
          preview: { clinic: null },
        });
        expect(await codeOf(drafts().confirm(context, draft.draftId, VISIT))).toBe(
          'DRAFT_INCOMPLETE',
        );
        expect(await saved()).toMatchObject({ clinics: 1, visits: 0 });
      });

      it('asks which one if several match', async () => {
        await services.clinics.create(context, { name: 'Smile' });
        await services.clinics.create(context, { name: 'SMILE' });
        const { missingFields, warnings } = await drafts().prepareExpense(context, {
          ...expense,
          clinicName: 'Smile',
        });
        expect(missingFields).toEqual(['clinicId']);
        expect(warnings[0]).toMatchObject({ code: 'CLINIC_AMBIGUOUS', related: [{}, {}] });
      });
    });

    it('warns about possible duplicates and similar clinics', async () => {
      await services.clinics.create(context, { name: 'Smile Clinic' });
      const { id } = await services.visits.create(context, { visitDate: '2026-12-22' });
      await services.expenses.create(context, { ...expense, amount: '250.00' } as never);

      const { warnings } = await drafts().prepareVisit(context, {
        visitDate: '2026-12-22',
        newClinic: { name: 'smile-clinic' },
        expenses: [{ amount: '250', currency: 'USD', category: 'crown' }],
      });

      expect(warnings.map(({ code }) => code)).toEqual([
        'NO_TREATMENTS',
        'SIMILAR_CLINIC',
        'POSSIBLE_DUPLICATE_VISIT',
        'POSSIBLE_DUPLICATE_EXPENSE',
      ]);
      expect(warnings[2]?.related).toEqual([{ id, name: 'Visit on 2026-12-22' }]);
    });
  });

  describe('confirming', () => {
    it('MCP-5: saves the visit, its payments and the new clinic together', async () => {
      const { draftId } = await drafts().prepareVisit(context, {
        ...visit,
        newClinic: { name: 'Example' },
        expenses: [{ amount: '250', currency: 'USD', category: 'root_canal' }],
      });

      const result = await drafts().confirm(context, draftId, VISIT);

      expect(result).toMatchObject({
        status: 'confirmed',
        alreadyConfirmed: false,
        visit: {
          visitDate: '2026-12-22',
          clinic: { name: 'Example' },
          source: 'mcp',
          expenses: [{ amount: '250.00', clinic: { name: 'Example' }, source: 'mcp' }],
        },
        clinic: { name: 'Example', source: 'mcp' },
        expense: null,
      });
      expect(await saved()).toEqual({ visits: 1, clinics: 1, expenses: 1 });
    });

    it('saves a single expense and a single clinic', async () => {
      const paid = await drafts().prepareExpense(context, expense);
      expect(await drafts().confirm(context, paid.draftId, EXPENSE)).toMatchObject({
        expense: { amount: '250.00', visit: null },
        visit: null,
      });
      const clinic = await drafts().prepareClinic(context, { name: 'Example', phone: '1' });
      expect(await drafts().confirm(context, clinic.draftId, VISIT)).toMatchObject({
        clinic: { name: 'Example', phone: '1' },
      });
    });

    it('MCP-6: returns the first result when it is repeated', async () => {
      const { draftId } = await drafts().prepareVisit(context, visit);
      const first = await drafts().confirm(context, draftId, VISIT);
      now = new Date(NOW.getTime() + 120 * MINUTE);

      const second = await drafts().confirm(context, draftId, VISIT);

      expect(second).toEqual({ ...first, alreadyConfirmed: true });
      expect(await saved()).toEqual({ visits: 1, clinics: 0, expenses: 0 });
    });

    it('MCP-6: saves once when two calls arrive at the same time', async () => {
      const { draftId } = await drafts().prepareVisit(context, visit);

      const results = await Promise.all(
        Array.from({ length: 4 }, () => drafts().confirm(context, draftId, VISIT)),
      );

      expect(results.filter(({ alreadyConfirmed }) => !alreadyConfirmed)).toHaveLength(1);
      expect(new Set(results.map((result) => result.visit?.id)).size).toBe(1);
      expect(await saved()).toEqual({ visits: 1, clinics: 0, expenses: 0 });
    });

    it('MCP-7: refuses a draft after an hour', async () => {
      const { draftId } = await drafts().prepareVisit(context, visit);
      now = new Date(NOW.getTime() + 60 * MINUTE);

      expect(await codeOf(drafts().review(context, draftId, VISIT))).toBe('DRAFT_EXPIRED');
      expect(await codeOf(drafts().confirm(context, draftId, VISIT))).toBe('DRAFT_EXPIRED');
      expect(await saved()).toEqual(NOTHING);
    });

    it('refuses an unknown draft and one of another kind', async () => {
      const { draftId } = await drafts().prepareExpense(context, expense);

      expect(await codeOf(drafts().confirm(context, draftId, VISIT))).toBe('DRAFT_TYPE_MISMATCH');
      for (const id of [UNKNOWN_ID, 'nonsense']) {
        expect(await codeOf(drafts().confirm(context, id, VISIT))).toBe('DRAFT_NOT_FOUND');
      }
      const other = { ...context, ownerId: '000000000000000000000002' };
      expect(await codeOf(drafts().confirm(other, draftId, EXPENSE))).toBe('DRAFT_NOT_FOUND');
      expect(await saved()).toEqual(NOTHING);
    });

    it('saves nothing at all if one part fails, and can be tried again', async () => {
      const { draftId } = await drafts().prepareVisit(context, {
        ...visit,
        newClinic: { name: 'Example' },
        expenses: [{ amount: '1', currency: 'USD', category: 'crown' }],
      });
      const { expenses } = database.repositories;
      const create = expenses.create.bind(expenses);
      expenses.create = () => Promise.reject(new Error('Disk full'));
      try {
        await expect(drafts().confirm(context, draftId, VISIT)).rejects.toThrow('Disk full');
      } finally {
        expenses.create = create;
      }
      expect(await saved()).toEqual(NOTHING);

      await drafts().confirm(context, draftId, VISIT);
      expect(await saved()).toEqual({ visits: 1, clinics: 1, expenses: 1 });
    });

    it('fails if the clinic was deleted since the preview', async () => {
      const { id } = await services.clinics.create(context, { name: 'Example' });
      const { draftId } = await drafts().prepareVisit(context, { ...visit, clinicId: id });
      await services.clinics.delete(context, id);

      expect(await codeOf(drafts().confirm(context, draftId, VISIT))).toEqual([
        'clinicId NOT_FOUND',
      ]);
      expect(await saved()).toEqual(NOTHING);
    });
  });

  describe('cancelling and correcting', () => {
    it('makes a draft unusable, and can be repeated', async () => {
      const { draftId } = await drafts().prepareVisit(context, visit);
      await drafts().cancel(context, draftId);
      await drafts().cancel(context, draftId);

      expect(await codeOf(drafts().confirm(context, draftId, VISIT))).toBe('DRAFT_CANCELLED');
      expect(await saved()).toEqual(NOTHING);
    });

    it('refuses to cancel or replace what is already saved', async () => {
      const { draftId } = await drafts().prepareExpense(context, expense);
      await drafts().confirm(context, draftId, EXPENSE);

      expect(await codeOf(drafts().cancel(context, draftId))).toBe('DRAFT_ALREADY_CONFIRMED');
      const correction = { ...expense, amount: '300', replacesDraftId: draftId };
      expect(await codeOf(drafts().prepareExpense(context, correction))).toBe(
        'DRAFT_ALREADY_CONFIRMED',
      );
    });

    it('replaces a draft, so only the corrected one can be saved', async () => {
      const wrong = await drafts().prepareExpense(context, expense);
      const right = await drafts().prepareExpense(context, {
        ...expense,
        amount: '300',
        replacesDraftId: wrong.draftId,
      });

      expect(await codeOf(drafts().confirm(context, wrong.draftId, EXPENSE))).toBe(
        'DRAFT_CANCELLED',
      );
      const { expense: stored } = await drafts().confirm(context, right.draftId, EXPENSE);
      expect(stored?.amount).toBe('300.00');
    });
  });

  it('MCP-10: logs every action and its outcome', async () => {
    const { draftId } = await drafts().prepareVisit(context, visit);
    await drafts().confirm(context, draftId, VISIT);
    await codeOf(drafts().cancel(context, draftId));
    await codeOf(drafts().prepareExpense(context, { amount: 'x' }));

    const entries = await database.models.AgentAuditLog.find({}).sort({ _id: 1 }).lean();
    expect(
      entries.map((entry) => `${entry.action} ${entry.resourceType} ${entry.operationStatus}`),
    ).toEqual([
      'prepare agent_draft succeeded',
      'confirm dental_visit succeeded',
      'cancel agent_draft failed',
      'prepare agent_draft failed',
    ]);
  });
});
