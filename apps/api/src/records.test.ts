import 'reflect-metadata';

import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { apiEnvSchema, parseEnv } from '@toothwallet/config';
import { Database } from '@toothwallet/database';
import {
  attachmentPageSchema,
  attachmentSchema,
  clinicPageSchema,
  clinicSchema,
  type CreateExpenseInput,
  dashboardSchema,
  dentalHistoryExportSchema,
  dentistListSchema,
  expensePageSchema,
  expenseSchema,
  expenseSummarySchema,
  familyMemberSchema,
  familySchema,
  problemSchema,
  toothHistorySchema,
  toothOverviewSchema,
  visitDetailSchema,
  visitPageSchema,
} from '@toothwallet/shared';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ZodType } from 'zod';

import { AUTH_ENV, fakeGoogle, signIn } from './auth/google-tokens.test-support.js';
import { createApp } from './create-app.js';

const UNKNOWN_ID = 'ffffffffffffffffffffffff';

describe('REST API records', () => {
  let replicaSet: MongoMemoryReplSet;
  let app: NestExpressApplication;
  /** A second connection, to prepare data that has no endpoint yet. */
  let database: Database;
  let familyId: string;
  /** The profile of the person who is signed in. */
  let self: string;
  let directory: string;
  let authorization: string;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    directory = await mkdtemp(join(tmpdir(), 'toothwallet-'));
    const env = parseEnv(apiEnvSchema, {
      ...AUTH_ENV,
      ATTACHMENTS_DIR: directory,
      MONGODB_URI: replicaSet.getUri('toothwallet-test'),
      LOG_LEVEL: 'silent',
      LOCAL_OWNER_EMAIL: 'ann@example.com',
    });
    familyId = env.LOCAL_OWNER_ID;
    database = new Database({ uri: env.MONGODB_URI });
    await database.open();
    await database.syncIndexes();
    app = await createApp(env, fakeGoogle());
    await app.init();
    authorization = '';
    await vi.waitFor(() => call('GET', '/health', undefined, 200), 10_000);
    authorization = await signIn(app);
    self = await database.ownProfile(familyId);
  });

  afterAll(async () => {
    await app?.close();
    await database?.close();
    await replicaSet?.stop();
    if (directory) await rm(directory, { recursive: true });
  });

  beforeEach(async () => {
    await database.deleteAllRecords(familyId);
    await rm(join(directory, familyId), { recursive: true, force: true });
  });

  async function call(method: string, path: string, body: unknown, status: number) {
    const verb = method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete';
    const agent = request(app.getHttpServer());
    const response = await agent[verb](`/api/v1${path}`)
      .set({ Host: 'localhost:3000', Authorization: authorization })
      .send(body as object | undefined);
    expect(response.status, `${method} ${path}: ${response.text}`).toBe(status);
    expect(response.text ?? '').not.toMatch(/familyId|storageKey|"_id"/);
    return response;
  }

  /** Checks the body against its response schema. Fields missing from the schema are errors. */
  async function ok<T>(schema: ZodType<T>, method: string, path: string, body?: unknown) {
    const response = await call(method, path, body, method === 'POST' ? 201 : 200);
    const parsed = schema.parse(response.body);
    expect(response.body).toEqual(parsed);
    return parsed;
  }

  async function fails(status: number, method: string, path: string, body?: unknown) {
    const problem = problemSchema.parse((await call(method, path, body, status)).body);
    return {
      code: problem.code,
      detail: problem.detail,
      fields: problem.errors?.map((error) => `${error.path} ${error.code}`),
    };
  }

  const createClinic = (name = 'SmileClinic') => ok(clinicSchema, 'POST', '/clinics', { name });
  const createVisit = (fields: object = {}) =>
    ok(visitDetailSchema, 'POST', '/visits', {
      familyMemberId: self,
      visitDate: '2026-12-01',
      ...fields,
    });
  const createExpense = (fields: Partial<CreateExpenseInput> = {}) =>
    ok(expenseSchema, 'POST', '/expenses', {
      ...(!fields.visitId && { familyMemberId: self }),
      paymentDate: '2026-12-01',
      amount: '100',
      currency: 'EUR',
      category: 'crown',
      ...fields,
    });
  const createFile = (
    fields: { familyMemberId?: string; visitId?: string; expenseId?: string },
    storageKey = 'key',
  ) =>
    database.repositories.attachments.create(familyId, {
      familyMemberId: self,
      kind: 'xray',
      visitId: null,
      expenseId: null,
      fileName: 'scan.png',
      mimeType: 'image/png',
      size: 10,
      storageKey,
      ...fields,
    });

  describe('clinics', () => {
    it('creates, reads, changes and deletes', async () => {
      const clinic = await ok(clinicSchema, 'POST', '/clinics', {
        name: ' SmileClinic ',
        address: '12 Main Street',
      });
      expect(clinic).toMatchObject({
        name: 'SmileClinic',
        phone: null,
        source: 'web',
        visitCount: 0,
        expenseCount: 0,
        totalsByCurrency: [],
      });
      const path = `/clinics/${clinic.id}`;
      expect(await ok(clinicSchema, 'GET', path)).toEqual(clinic);

      const changed = await ok(clinicSchema, 'PATCH', path, { address: null, phone: '1' });
      expect(changed).toMatchObject({ name: 'SmileClinic', address: null, phone: '1' });

      await call('DELETE', path, undefined, 204);
      expect(await fails(404, 'GET', path)).toMatchObject({ code: 'NOT_FOUND' });
    });

    it('CLN-2: lists visits and spending per currency, directly and through visits', async () => {
      const [a, b] = [await createClinic('A'), await createClinic('B')];
      const visit = await createVisit({ clinicId: a.id });
      await createExpense({ visitId: visit.id, amount: '100.10' });
      await createExpense({ clinicId: a.id, amount: '0.20' });
      await createExpense({ clinicId: a.id, amount: '500', currency: 'JPY' });
      await createExpense();

      const { items } = await ok(clinicPageSchema, 'GET', '/clinics');
      expect(items.map(({ id }) => id)).toEqual([a.id, b.id]);
      expect(items[0]).toMatchObject({
        visitCount: 1,
        expenseCount: 3,
        totalsByCurrency: [
          { currency: 'EUR', total: '100.30', count: 2 },
          { currency: 'JPY', total: '500', count: 1 },
        ],
      });
      expect(items[1]).toMatchObject({ visitCount: 0, expenseCount: 0 });
      expect((await ok(clinicPageSchema, 'GET', '/clinics?search=b')).totalItems).toBe(1);
      expect((await ok(clinicPageSchema, 'GET', '/clinics?search=%00')).totalItems).toBe(0);
    });

    describe('CLN-3: deleting a clinic in use', () => {
      it('is refused while visits exist, and nothing changes', async () => {
        const clinic = await createClinic();
        const visit = await createVisit({ clinicId: clinic.id });
        await createExpense({ visitId: visit.id });
        await createVisit({ clinicId: clinic.id });

        expect(await fails(409, 'DELETE', `/clinics/${clinic.id}`)).toEqual({
          code: 'CLINIC_IN_USE',
          detail: 'This clinic cannot be deleted. It is used by 2 visits and 1 expense.',
          fields: undefined,
        });
        expect(await ok(visitDetailSchema, 'GET', `/visits/${visit.id}`)).toMatchObject({
          clinic: { id: clinic.id },
        });
      });

      it('is refused while an expense refers to it', async () => {
        const clinic = await createClinic();
        await createExpense({ clinicId: clinic.id });

        const { detail } = await fails(409, 'DELETE', `/clinics/${clinic.id}`);
        expect(detail).toMatch(/used by 1 expense\.$/);
      });

      it('works once its last visit is gone', async () => {
        const clinic = await createClinic();
        const visit = await createVisit({ clinicId: clinic.id });
        await call('DELETE', `/visits/${visit.id}`, undefined, 204);

        await call('DELETE', `/clinics/${clinic.id}`, undefined, 204);
      });
    });
  });

  describe('visits', () => {
    it('creates, reads, changes and deletes', async () => {
      const clinic = await createClinic();
      const visit = await createVisit({
        clinicId: clinic.id,
        dentist: { name: 'Dr. Sample' },
        treatments: [
          { type: 'crown', description: 'Ceramic', toothNumbers: [17, 16], toothSystem: 'FDI' },
          { type: 'cleaning' },
        ],
        notes: 'Note',
      });
      expect(visit).toMatchObject({
        clinic: { id: clinic.id, name: 'SmileClinic' },
        dentist: { name: 'Dr. Sample', specialty: null },
        treatments: [{ type: 'crown', toothNumbers: [16, 17] }, { type: 'cleaning' }],
        expenses: [],
        attachments: [],
      });
      const path = `/visits/${visit.id}`;
      expect(await ok(visitDetailSchema, 'GET', path)).toEqual(visit);

      const [crown] = visit.treatments;
      const changed = await ok(visitDetailSchema, 'PATCH', path, {
        clinicId: null,
        treatments: [{ id: crown!.id, type: 'crown', toothNumbers: [16] }],
      });
      expect(changed).toMatchObject({
        clinic: null,
        notes: 'Note',
        treatments: [{ id: crown!.id, toothNumbers: [16], description: null }],
      });

      await call('DELETE', path, undefined, 204);
      await fails(404, 'GET', path);
      await fails(404, 'PATCH', path, { notes: 'x' });
      await fails(404, 'DELETE', path);
    });

    it('VIS-9: shows expenses, exact totals and files, including files of expenses', async () => {
      const visit = await createVisit();
      const expense = await createExpense({ visitId: visit.id, amount: '0.10' });
      await createExpense({ visitId: visit.id, amount: '0.20' });
      await createFile({ visitId: visit.id }, 'a');
      await createFile({ expenseId: expense.id }, 'b');

      const detail = await ok(visitDetailSchema, 'GET', `/visits/${visit.id}`);
      expect(detail.totalsByCurrency).toEqual([{ currency: 'EUR', total: '0.30', count: 2 }]);
      expect(detail).toMatchObject({ expenseCount: 2, attachmentCount: 2 });
      expect(detail.expenses).toHaveLength(2);
      expect(detail.attachments).toHaveLength(2);

      const { items } = await ok(visitPageSchema, 'GET', '/visits');
      expect(items[0]).toMatchObject({ expenseCount: 2, attachmentCount: 2 });
    });

    it('VIS-8: filters, sorts and pages', async () => {
      const clinic = await createClinic();
      await createVisit({ visitDate: '2026-01-10', clinicId: clinic.id });
      await createVisit({
        visitDate: '2026-02-10',
        treatments: [{ type: 'filling', toothNumbers: [16] }],
      });
      await createVisit({
        visitDate: '2026-03-10',
        treatments: [{ type: 'crown', toothNumbers: [16] }, { type: 'filling' }],
      });
      const months = async (query: string) =>
        (await ok(visitPageSchema, 'GET', `/visits?${query}`)).items.map(({ visitDate }) =>
          visitDate.slice(5, 7),
        );

      expect(await months('')).toEqual(['03', '02', '01']);
      expect(await months('sort=oldest')).toEqual(['01', '02', '03']);
      expect(await months('page=2&pageSize=2')).toEqual(['01']);
      expect(await months('from=2026-02-01&to=2026-02-28')).toEqual(['02']);
      expect(await months(`clinicId=${clinic.id}`)).toEqual(['01']);
      expect(await months('treatmentType=filling')).toEqual(['03', '02']);
      expect(await months('toothNumber=16')).toEqual(['03', '02']);
      expect(await months('toothNumber=16&treatmentType=filling')).toEqual(['02']);
    });

    it('DEL-1: keeps expenses and files when a visit is deleted', async () => {
      const clinic = await createClinic();
      const visit = await createVisit({ clinicId: clinic.id });
      const expense = await createExpense({ visitId: visit.id });
      const file = await createFile({ visitId: visit.id });

      await call('DELETE', `/visits/${visit.id}`, undefined, 204);

      expect(await ok(expenseSchema, 'GET', `/expenses/${expense.id}`)).toMatchObject({
        visit: null,
        clinic: { id: clinic.id },
      });
      expect(await ok(attachmentSchema, 'GET', `/attachments/${file.id}`)).toMatchObject({
        visitId: null,
      });
    });

    it('rejects invalid input with precise errors', async () => {
      expect(await fails(400, 'POST', '/visits', { userId: 'x' })).toEqual({
        code: 'VALIDATION_ERROR',
        detail: 'One or more fields are invalid.',
        fields: ['familyMemberId REQUIRED', 'visitDate REQUIRED', 'userId INVALID_VALUE'],
      });
      expect(
        (await fails(400, 'POST', '/visits', { familyMemberId: self, visitDate: '2999-01-01' }))
          .fields,
      ).toEqual(['visitDate DATE_IN_FUTURE']);
      expect(
        await fails(422, 'POST', '/visits', {
          familyMemberId: self,
          visitDate: '2026-12-01',
          clinicId: UNKNOWN_ID,
        }),
      ).toMatchObject({ code: 'REFERENCE_NOT_FOUND', fields: ['clinicId NOT_FOUND'] });
      expect((await fails(400, 'GET', '/visits?toothNumber=19')).fields).toEqual([
        'toothNumber INVALID_TOOTH',
      ]);
      const visit = await createVisit();
      expect(
        (
          await fails(400, 'PATCH', `/visits/${visit.id}`, {
            treatments: [{ id: UNKNOWN_ID, type: 'crown' }],
          })
        ).fields,
      ).toEqual(['treatments.0.id INVALID_VALUE']);
    });

    it('suggests dentists, most visited first', async () => {
      await createVisit({ dentist: { name: 'Dr. A', specialty: 'Surgery' } });
      await createVisit({ visitDate: '2026-12-02', dentist: { name: 'Dr. A' } });
      await createVisit({ dentist: { name: 'Dr. B' } });
      await createVisit();

      const { items } = await ok(dentistListSchema, 'GET', '/dentists');
      expect(items).toEqual([
        { name: 'Dr. A', specialty: 'Surgery', visitCount: 2 },
        { name: 'Dr. B', specialty: null, visitCount: 1 },
      ]);
      expect((await ok(dentistListSchema, 'GET', '/dentists?search=b')).items).toHaveLength(1);
    });
  });

  describe('teeth', () => {
    it('TTH-2: lists treated teeth and the history of one', async () => {
      await createVisit({
        visitDate: '2026-01-01',
        treatments: [
          { type: 'filling', toothNumbers: [36] },
          { type: 'root_canal', toothNumbers: [16] },
        ],
      });
      await createVisit({ treatments: [{ type: 'crown', toothNumbers: [16] }] });

      expect((await ok(toothOverviewSchema, 'GET', `/teeth?memberId=${self}`)).items).toEqual([
        {
          toothNumber: 16,
          name: 'upper right first molar',
          treatmentCount: 2,
          lastTreatedOn: '2026-12-01',
        },
        {
          toothNumber: 36,
          name: 'lower left first molar',
          treatmentCount: 1,
          lastTreatedOn: '2026-01-01',
        },
      ]);

      const history = await ok(toothHistorySchema, 'GET', `/teeth/16/history?memberId=${self}`);
      expect(history).toMatchObject({ toothNumber: 16, totalItems: 2 });
      expect(history.items.map(({ treatments }) => treatments.map(({ type }) => type))).toEqual([
        ['crown'],
        ['root_canal'],
      ]);
      expect((await fails(400, 'GET', `/teeth/19/history?memberId=${self}`)).fields).toEqual([
        ' INVALID_TOOTH',
      ]);
    });
  });

  describe('expenses', () => {
    it('creates, reads, changes and deletes', async () => {
      const expense = await createExpense({ amount: '120.5', description: 'Crown' });
      expect(expense).toMatchObject({ amount: '120.50', visit: null, clinic: null });
      const path = `/expenses/${expense.id}`;
      expect(await ok(expenseSchema, 'GET', path)).toEqual(expense);

      expect(await ok(expenseSchema, 'PATCH', path, { amount: '99' })).toMatchObject({
        amount: '99.00',
        description: 'Crown',
      });

      const file = await createFile({ expenseId: expense.id });
      expect(await ok(expenseSchema, 'GET', path)).toMatchObject({ attachmentCount: 1 });
      await call('DELETE', path, undefined, 204);
      await fails(404, 'GET', path);
      expect(await ok(attachmentSchema, 'GET', `/attachments/${file.id}`)).toMatchObject({
        expenseId: null,
      });
    });

    it("EXP-9: a linked expense uses the visit's clinic", async () => {
      const [a, b] = [await createClinic('A'), await createClinic('B')];
      const visit = await createVisit({ clinicId: a.id });
      const { id } = await createExpense({ clinicId: b.id });
      const path = `/expenses/${id}`;

      expect(await ok(expenseSchema, 'PATCH', path, { visitId: visit.id })).toMatchObject({
        visit: { id: visit.id, visitDate: '2026-12-01' },
        clinic: { name: 'A' },
      });
      expect((await fails(400, 'PATCH', path, { clinicId: b.id })).fields).toEqual([
        'clinicId INVALID_VALUE',
      ]);
      expect(
        await ok(expenseSchema, 'PATCH', path, { visitId: null, clinicId: b.id }),
      ).toMatchObject({ visit: null, clinic: { name: 'B' } });
    });

    it('rejects invalid amounts, dates and links', async () => {
      const valid = {
        familyMemberId: self,
        paymentDate: '2026-12-01',
        amount: '10.55',
        currency: 'EUR',
        category: 'crown',
      };
      const post = async (change: object, status = 400) =>
        (await fails(status, 'POST', '/expenses', { ...valid, ...change })).fields;

      expect(await post({ amount: 10.55 })).toEqual(['amount INVALID_FORMAT']);
      expect(await post({ amount: '10.555' })).toEqual(['amount INVALID_AMOUNT']);
      expect(await post({ currency: 'eur' })).toEqual(['currency INVALID_CURRENCY']);
      expect(await post({ paymentDate: '2999-01-01' })).toEqual(['paymentDate DATE_IN_FUTURE']);
      expect(await post({ visitId: UNKNOWN_ID }, 422)).toEqual(['visitId NOT_FOUND']);

      const { id } = await createExpense({ amount: '10.55' });
      expect((await fails(400, 'PATCH', `/expenses/${id}`, { currency: 'JPY' })).fields).toEqual([
        'amount INVALID_AMOUNT',
      ]);
    });

    it('EXP-6, EXP-7: summarizes exactly and never combines currencies', async () => {
      const visit = await createVisit();
      for (const amount of ['0.10', '0.20']) await createExpense({ amount, visitId: visit.id });
      await createExpense({ amount: '5', category: 'cleaning', paymentDate: '2026-10-05' });
      await createExpense({ amount: '1200', currency: 'JPY', paymentDate: '2026-11-05' });
      await createExpense({ amount: '1.125', currency: 'KWD' });

      const { member: person } = await createVisit();
      const member = { member: person };
      expect(await ok(expenseSummarySchema, 'GET', '/expenses/summary')).toEqual({
        totalsByCurrency: [
          { currency: 'EUR', total: '5.30', count: 3 },
          { currency: 'JPY', total: '1200', count: 1 },
          { currency: 'KWD', total: '1.125', count: 1 },
        ],
        byCategory: [
          { currency: 'EUR', category: 'cleaning', total: '5.00', count: 1 },
          { currency: 'EUR', category: 'crown', total: '0.30', count: 2 },
          { currency: 'JPY', category: 'crown', total: '1200', count: 1 },
          { currency: 'KWD', category: 'crown', total: '1.125', count: 1 },
        ],
        byMember: [
          { ...member, currency: 'EUR', total: '5.30', count: 3 },
          { ...member, currency: 'JPY', total: '1200', count: 1 },
          { ...member, currency: 'KWD', total: '1.125', count: 1 },
        ],
        byMonth: {
          months: ['2026-10', '2026-11', '2026-12'],
          series: [
            { currency: 'EUR', totals: ['5.00', '0.00', '0.30'] },
            { currency: 'JPY', totals: ['0', '1200', '0'] },
            { currency: 'KWD', totals: ['0.000', '0.000', '1.125'] },
          ],
        },
      });

      const count = async (query: string) =>
        (await ok(expensePageSchema, 'GET', `/expenses?${query}`)).totalItems;
      const total = async (query: string) =>
        (await ok(expenseSummarySchema, 'GET', `/expenses/summary?${query}`)).totalsByCurrency
          .length;
      expect([await count('currency=EUR'), await total('currency=EUR')]).toEqual([3, 1]);
      expect(await count('category=cleaning')).toBe(1);
      expect(await count(`visitId=${visit.id}`)).toBe(2);
      expect(await count('linked=false')).toBe(3);
      expect(await count('from=2026-11-01&to=2026-11-30')).toBe(1);
      expect(await total('category=surgery')).toBe(0);
    });
  });

  describe('attachments', () => {
    const PNG = Buffer.from('\x89PNG\r\n\x1a\n and the rest of the picture', 'latin1');

    function send(
      fields: Record<string, string>,
      content = PNG,
      file = { filename: 'scan.png', contentType: 'image/png' },
    ) {
      const upload = request(app.getHttpServer())
        .post('/api/v1/attachments')
        .set({ Host: 'localhost:3000', Authorization: authorization });
      const isLinked = fields.visitId ?? fields.expenseId;
      const all = { ...(!isLinked && { familyMemberId: self }), ...fields };
      for (const [name, value] of Object.entries(all)) void upload.field(name, value);
      return upload.attach('file', content, file);
    }

    async function refused(upload: ReturnType<typeof send>) {
      const response = await upload;
      const { code, errors } = problemSchema.parse(response.body);
      expect(await storedFiles(), 'nothing is stored').toEqual([]);
      const { totalItems } = await ok(attachmentPageSchema, 'GET', '/attachments');
      expect(totalItems).toBe(0);
      return [response.status, code, ...(errors ?? []).map((error) => error.path)];
    }

    const storedFiles = () => readdir(join(directory, familyId)).catch(() => []);

    it('ATT-1: uploads, opens, downloads and deletes a file', async () => {
      const visit = await createVisit();
      const response = await send({ kind: 'xray', visitId: visit.id }, PNG, {
        filename: 'Röntgen "links".png',
        contentType: 'image/png',
      });

      expect(response.status, response.text).toBe(201);
      const file = attachmentSchema.strict().parse(response.body);
      expect(file).toMatchObject({
        kind: 'xray',
        visitId: visit.id,
        expenseId: null,
        fileName: 'Röntgen _links_.png',
        mimeType: 'image/png',
        size: PNG.length,
      });
      const detail = await ok(visitDetailSchema, 'GET', `/visits/${visit.id}`);
      expect(detail.attachments).toEqual([file]);
      // The name on disk reveals nothing.
      expect(await storedFiles()).toEqual([expect.stringMatching(/^[0-9a-f-]{36}$/)]);

      const path = `/attachments/${file.id}`;
      const opened = await call('GET', `${path}/content`, undefined, 200);
      expect(opened.body).toEqual(PNG);
      expect(opened.headers).toMatchObject({
        'content-type': 'image/png',
        'content-disposition': expect.stringMatching(
          /^inline;.*filename\*=UTF-8''R%C3%B6ntgen%20_links_\.png$/,
        ),
        'cache-control': 'no-store',
        'cross-origin-resource-policy': 'same-origin',
        'x-content-type-options': 'nosniff',
      });
      const saved = await call('GET', `${path}/content?download=true`, undefined, 200);
      expect(saved.headers['content-disposition']).toMatch(/^attachment;/);

      await call('DELETE', path, undefined, 204);
      expect(await storedFiles()).toEqual([]);
      await fails(404, 'GET', path);
      await fails(404, 'GET', `${path}/content`);
      await fails(404, 'DELETE', path);
    });

    it('links an upload to an expense, or to nothing', async () => {
      const expense = await createExpense();

      const linked = await send({ kind: 'receipt', expenseId: expense.id });
      expect(linked.body).toMatchObject({ expenseId: expense.id, visitId: null });
      expect((await send({ kind: 'photo' })).body).toMatchObject({ expenseId: null });
    });

    it('refuses invalid file types', async () => {
      const text = { filename: 'notes.txt', contentType: 'text/plain' };
      expect(await refused(send({ kind: 'other' }, Buffer.from('hello'), text))).toEqual([
        415,
        'UNSUPPORTED_FILE_TYPE',
      ]);
      const page = Buffer.from('<script>alert(1)</script>');
      expect(await refused(send({ kind: 'photo' }, page))).toEqual([415, 'UNSUPPORTED_FILE_TYPE']);
    });

    it('accepts 20 MB and refuses more', async () => {
      const limit = 20 * 1024 * 1024;
      const tooLarge = Buffer.concat([PNG, Buffer.alloc(limit)]);

      expect(await refused(send({ kind: 'photo' }, tooLarge))).toEqual([413, 'FILE_TOO_LARGE']);
      expect((await send({ kind: 'photo' }, tooLarge.subarray(0, limit))).status).toBe(201);
    });

    it('refuses missing files, wrong fields and unknown records', async () => {
      const { id: visitId } = await createVisit();
      const { id: expenseId } = await createExpense();

      const empty = request(app.getHttpServer())
        .post('/api/v1/attachments')
        .set({ Host: 'localhost:3000', Authorization: authorization })
        .field('kind', 'photo')
        .field('familyMemberId', self);
      expect(await refused(empty)).toEqual([400, 'VALIDATION_ERROR', 'file']);
      expect(await refused(send({ kind: 'photo' }, Buffer.alloc(0)))).toEqual([
        400,
        'VALIDATION_ERROR',
        'file',
      ]);
      expect(await refused(send({ kind: 'selfie', userId: 'x' }))).toEqual([
        400,
        'VALIDATION_ERROR',
        'kind',
        'userId',
      ]);
      expect(await refused(send({ kind: 'photo', visitId, expenseId }))).toEqual([
        400,
        'VALIDATION_ERROR',
        'expenseId',
      ]);
      expect(await refused(send({ kind: 'photo', visitId: UNKNOWN_ID }))).toEqual([
        422,
        'REFERENCE_NOT_FOUND',
        'visitId',
      ]);
    });

    it('refuses uploads sent by other websites', async () => {
      const upload = send({ kind: 'photo' }).set('Origin', 'https://example.com');
      expect(await refused(upload)).toEqual([403, 'FORBIDDEN_ORIGIN']);
    });

    it('lists, filters and relinks file descriptions', async () => {
      const visit = await createVisit();
      const expense = await createExpense();
      const file = await createFile({ visitId: visit.id });
      const path = `/attachments/${file.id}`;
      const count = async (query: string) =>
        (await ok(attachmentPageSchema, 'GET', `/attachments?${query}`)).totalItems;
      expect([await count('linked=true'), await count('linked=false')]).toEqual([1, 0]);

      expect((await fails(400, 'PATCH', path, { expenseId: expense.id })).fields).toEqual([
        'expenseId INVALID_VALUE',
      ]);
      expect(
        (await fails(422, 'PATCH', path, { visitId: null, expenseId: UNKNOWN_ID })).fields,
      ).toEqual(['expenseId NOT_FOUND']);
      expect(
        await ok(attachmentSchema, 'PATCH', path, {
          visitId: null,
          expenseId: expense.id,
          kind: 'receipt',
        }),
      ).toMatchObject({ visitId: null, expenseId: expense.id, kind: 'receipt' });

      await ok(attachmentSchema, 'PATCH', path, { expenseId: null });
      expect([await count('linked=true'), await count('linked=false')]).toEqual([0, 1]);
    });
  });

  describe('dashboard', () => {
    it('is empty for a new user', async () => {
      const dashboard = await ok(dashboardSchema, 'GET', '/dashboard');

      expect(dashboard).toMatchObject({ visitCount: 0, clinicCount: 0, recentActivity: [] });
      expect(dashboard.monthlySpending.months).toHaveLength(12);
      expect(dashboard.monthlySpending.series).toEqual([]);
    });

    it('DSH-1 to DSH-4: shows counts, totals, recent records and the last 12 months', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const clinic = await createClinic();
      const visit = await createVisit({ visitDate: today, clinicId: clinic.id });
      await createExpense({ visitId: visit.id, paymentDate: today, amount: '7' });
      await createExpense({ paymentDate: '2020-01-01', amount: '3' });
      for (let day = 1; day <= 9; day += 1) await createVisit({ visitDate: `2019-01-0${day}` });

      const dashboard = await ok(dashboardSchema, 'GET', '/dashboard');

      expect(dashboard).toMatchObject({ visitCount: 10, clinicCount: 1 });
      expect(dashboard.totalsByCurrency).toEqual([{ currency: 'EUR', total: '10.00', count: 2 }]);
      expect(dashboard.recentVisits).toHaveLength(5);
      expect(dashboard.recentExpenses).toHaveLength(2);
      // The linked expense is part of its visit and not repeated.
      expect(dashboard.recentActivity.map(({ type }) => type)).toEqual([
        'visit',
        'expense',
        ...Array<string>(6).fill('visit'),
      ]);
      const { months, series } = dashboard.monthlySpending;
      expect(months.at(-1)).toBe(today.slice(0, 7));
      expect(series).toEqual([
        { currency: 'EUR', totals: [...Array<string>(11).fill('0.00'), '7.00'] },
      ]);
    });
  });

  describe('export', () => {
    it('contains only what was asked for, with totals that match the listed expenses', async () => {
      const visit = await createVisit({
        visitDate: '2026-06-30',
        treatments: [{ type: 'crown', toothNumbers: [16] }],
        notes: 'Private',
      });
      // Paid after the exported period, but listed with its visit.
      await createExpense({ visitId: visit.id, paymentDate: '2026-07-02', amount: '10' });
      await createExpense({ paymentDate: '2026-06-01', amount: '5' });
      await createVisit({ visitDate: '2026-01-01' });

      const path = `/exports/dental-history?memberId=${self}&format=json`;
      const short = await ok(dentalHistoryExportSchema, 'GET', `${path}&includeExpenses=false`);
      expect(short.visits.map(({ visitDate }) => visitDate)).toEqual(['2026-01-01', '2026-06-30']);
      expect(short.visits[1]).toMatchObject({ notes: null, expenses: null });
      expect(short).toMatchObject({ otherExpenses: null, totalsByCurrency: null });
      expect(short.teeth).toEqual([
        {
          toothNumber: 16,
          name: 'upper right first molar',
          treatments: [{ visitDate: '2026-06-30', type: 'crown', description: null }],
        },
      ]);

      const full = await ok(
        dentalHistoryExportSchema,
        'GET',
        `${path}&from=2026-06-01&to=2026-06-30&includeNotes=true`,
      );
      expect(full.visits).toHaveLength(1);
      expect(full.visits[0]).toMatchObject({ notes: 'Private', expenses: [{ amount: '10.00' }] });
      expect(full.otherExpenses).toHaveLength(1);
      expect(full.totalsByCurrency).toEqual([{ currency: 'EUR', total: '15.00', count: 2 }]);
    });

    it('lists files, and receipts only together with expenses', async () => {
      const visit = await createVisit();
      const linked = await createExpense({ visitId: visit.id });
      const other = await createExpense();
      await createFile({ visitId: visit.id }, 'a');
      await createFile({ expenseId: linked.id }, 'b');
      await createFile({ expenseId: other.id }, 'c');
      const path = `/exports/dental-history?memberId=${self}&format=json`;

      const full = await ok(dentalHistoryExportSchema, 'GET', path);
      expect(full.visits[0]?.files).toHaveLength(2);
      expect(full.otherExpenses?.[0]?.files).toEqual([{ fileName: 'scan.png', kind: 'xray' }]);

      const short = await ok(dentalHistoryExportSchema, 'GET', `${path}&includeExpenses=false`);
      expect(short.visits[0]?.files).toHaveLength(1);
    });

    it('PDF-1: is a PDF unless JSON is requested', async () => {
      await createVisit();
      const response = await call(
        'GET',
        `/exports/dental-history?memberId=${self}&name=Sam`,
        undefined,
        200,
      );

      expect(response.headers).toMatchObject({
        'content-type': 'application/pdf',
        'cache-control': 'no-store',
        'content-disposition': expect.stringMatching(
          /^attachment; filename=toothwallet-history-\d{4}-\d\d-\d\d\.pdf$/,
        ),
      });
      expect((response.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
      const { fields } = await fails(
        400,
        'GET',
        `/exports/dental-history?memberId=${self}&format=docx`,
      );
      expect(fields).toEqual(['format INVALID_VALUE']);
    });

    it('downloads JSON as a file', async () => {
      const response = await call(
        'GET',
        `/exports/dental-history?memberId=${self}&format=json`,
        undefined,
        200,
      );

      expect(response.headers['content-disposition']).toMatch(
        /^attachment; filename=toothwallet-history-\d{4}-\d\d-\d\d\.json$/,
      );
      expect(response.headers['cache-control']).toBe('no-store');
    });
  });

  describe('errors', () => {
    it('answers 404 for a malformed ID and 400 for broken JSON', async () => {
      for (const path of ['/visits/abc', '/expenses/abc', '/clinics/abc', '/attachments/abc']) {
        expect(await fails(404, 'GET', path)).toMatchObject({ code: 'NOT_FOUND' });
      }
      const response = await request(app.getHttpServer())
        .post('/api/v1/clinics')
        .set({
          Host: 'localhost:3000',
          Authorization: authorization,
          'Content-Type': 'application/json',
        })
        .send('{"name":');
      expect(response.status).toBe(400);
      expect(problemSchema.parse(response.body).code).toBe('VALIDATION_ERROR');
    });
  });

  describe('family members', () => {
    let tom: string;

    beforeEach(async () => {
      const member = await ok(familyMemberSchema, 'POST', '/families/me/members', {
        firstName: 'Tom',
        relationship: 'child',
      });
      tom = member.id;
    });
    afterEach(() => database.models.FamilyMember.deleteMany({ relationship: { $eq: 'child' } }));

    const archiveTom = () => call('DELETE', `/families/me/members/${tom}`, undefined, 204);
    const TOM = { firstName: 'Tom', lastName: null, isArchived: false };

    it('FAM-10: every record names its member, and only an own member is accepted', async () => {
      const visit = await createVisit({ familyMemberId: tom.toUpperCase() });
      expect(visit.member).toEqual({ id: tom, ...TOM });
      expect((await createExpense({ familyMemberId: tom })).member).toEqual({ id: tom, ...TOM });
      const file = await createFile({ familyMemberId: tom });
      expect((await ok(attachmentSchema, 'GET', `/attachments/${file.id}`)).member.id).toBe(tom);

      const unknown = { familyMemberId: UNKNOWN_ID };
      const paid = { paymentDate: '2026-12-01', amount: '1', currency: 'EUR', category: 'crown' };
      for (const [path, body] of [
        ['/visits', { visitDate: '2026-12-01' }],
        ['/expenses', paid],
      ] as const) {
        expect((await fails(400, 'POST', path, body)).fields).toEqual(['familyMemberId REQUIRED']);
        expect(await fails(422, 'POST', path, { ...body, ...unknown })).toMatchObject({
          code: 'REFERENCE_NOT_FOUND',
          fields: ['familyMemberId NOT_FOUND'],
        });
      }
      const change = await fails(422, 'PATCH', `/visits/${visit.id}`, unknown);
      expect(change.fields).toEqual(['familyMemberId NOT_FOUND']);
    });

    it('FAM-11: linked expenses and files have the member of what they are linked to', async () => {
      const visit = await createVisit({ familyMemberId: tom });
      const expense = await createExpense({ visitId: visit.id });
      expect(expense.member.id).toBe(tom);

      const other = { visitId: visit.id, familyMemberId: self };
      const paid = { paymentDate: '2026-12-01', amount: '1', currency: 'EUR', category: 'crown' };
      const wrong = ['familyMemberId INVALID_VALUE'];
      expect((await fails(400, 'POST', '/expenses', { ...paid, ...other })).fields).toEqual(wrong);
      const path = `/expenses/${expense.id}`;
      expect((await fails(400, 'PATCH', path, { familyMemberId: self })).fields).toEqual(wrong);

      // Linking brings the member along, for the files of the expense too. Unlinking keeps it.
      const mine = await createExpense();
      const receipt = await createFile({ expenseId: mine.id });
      const memberOfReceipt = async () =>
        (await ok(attachmentSchema, 'GET', `/attachments/${receipt.id}`)).member.id;
      expect(mine.member.id).toBe(self);
      await ok(expenseSchema, 'PATCH', `/expenses/${mine.id}`, { visitId: visit.id });
      expect(await memberOfReceipt()).toBe(tom);
      const unlinked = await ok(expenseSchema, 'PATCH', `/expenses/${mine.id}`, { visitId: null });
      expect([unlinked.member.id, await memberOfReceipt()]).toEqual([tom, tom]);
    });

    it('moves a visit with its expenses and files, and nothing else', async () => {
      const visit = await createVisit();
      const expense = await createExpense({ visitId: visit.id });
      await createFile({ visitId: visit.id }, 'a');
      await createFile({ expenseId: expense.id }, 'b');
      await createVisit();
      await createExpense();

      const moved = await ok(visitDetailSchema, 'PATCH', `/visits/${visit.id}`, {
        familyMemberId: tom,
      });
      const { expenses, attachments, ...rest } = moved;
      expect([rest, ...expenses, ...attachments].map(({ member }) => member.id)).toEqual(
        Array(4).fill(tom),
      );
      expect((await ok(visitPageSchema, 'GET', `/visits?memberId=${self}`)).totalItems).toBe(1);
      expect((await ok(expensePageSchema, 'GET', `/expenses?memberId=${self}`)).totalItems).toBe(1);
    });

    it('FAM-12, FAM-13: lists and totals for the family or one member, teeth only for one', async () => {
      const treatments = [{ type: 'filling', toothNumbers: [16] }];
      const mine = await createVisit({ treatments });
      const toms = await createVisit({ treatments, familyMemberId: tom, notes: 'Tom only' });
      await createExpense({ visitId: mine.id, amount: '1' });
      await createExpense({ visitId: toms.id, amount: '20' });
      await createExpense({ familyMemberId: tom, amount: '300' });

      const total = async (query: string) => {
        const summary = await ok(expenseSummarySchema, 'GET', `/expenses/summary${query}`);
        return summary.totalsByCurrency[0]?.total;
      };
      const query = `?memberId=${tom}`;
      expect([await total(''), await total(query), await total(`?memberId=${self}`)]).toEqual([
        '321.00',
        '320.00',
        '1.00',
      ]);
      expect((await ok(visitPageSchema, 'GET', '/visits')).totalItems).toBe(2);
      expect((await ok(visitPageSchema, 'GET', `/visits${query}`)).items[0]?.id).toBe(toms.id);
      expect((await ok(dashboardSchema, 'GET', `/dashboard${query}`)).visitCount).toBe(1);
      expect((await ok(visitPageSchema, 'GET', `/visits?memberId=${UNKNOWN_ID}`)).items).toEqual(
        [],
      );

      expect((await fails(400, 'GET', '/teeth')).fields).toEqual(['memberId REQUIRED']);
      expect((await fails(400, 'GET', '/teeth/16/history')).fields).toEqual(['memberId REQUIRED']);
      const { items } = await ok(toothOverviewSchema, 'GET', `/teeth${query}`);
      expect(items).toMatchObject([{ toothNumber: 16, treatmentCount: 1 }]);
      const history = await ok(toothHistorySchema, 'GET', `/teeth/16/history${query}`);
      expect(history.items.map(({ visitId }) => visitId)).toEqual([toms.id]);

      const path = '/exports/dental-history?format=json&includeNotes=true';
      expect((await fails(400, 'GET', path)).fields).toEqual(['memberId REQUIRED']);
      const exported = await ok(dentalHistoryExportSchema, 'GET', `${path}&memberId=${tom}`);
      expect(exported.member).toEqual({ firstName: 'Tom', lastName: null });
      expect(exported.visits.map(({ notes }) => notes)).toEqual(['Tom only']);
      expect(exported.totalsByCurrency).toMatchObject([{ total: '320.00' }]);
      await fails(404, 'GET', `${path}&memberId=${UNKNOWN_ID}`);
    });

    it('FAM-14: totals per member, currency and year add up exactly, archived ones included', async () => {
      const today = new Date();
      const year = today.getFullYear();
      const mine = await createVisit({ visitDate: `${year}-01-01` });
      const toms = await createVisit({ visitDate: '2020-05-05', familyMemberId: tom });
      const pay = (fields: object) => createExpense({ paymentDate: `${year}-01-01`, ...fields });
      await pay({ visitId: mine.id, amount: '0.10' });
      await pay({ amount: '0.20' });
      await pay({ visitId: toms.id, amount: '0.30' });
      await pay({ familyMemberId: tom, amount: '1200', currency: 'JPY' });
      await pay({ familyMemberId: tom, amount: '1000.05', paymentDate: '2020-05-05' });
      await archiveTom();

      const me = expect.objectContaining({ id: self, isArchived: false }) as object;
      const him = expect.objectContaining({ id: tom, isArchived: true }) as object;
      const all = await ok(dashboardSchema, 'GET', '/dashboard');
      expect(all.totalsByCurrency).toEqual([
        { currency: 'EUR', total: '1000.65', count: 4 },
        { currency: 'JPY', total: '1200', count: 1 },
      ]);
      expect(all.byMember).toEqual([
        { member: me, currency: 'EUR', total: '0.30', count: 2 },
        { member: him, currency: 'EUR', total: '1000.35', count: 2 },
        { member: him, currency: 'JPY', total: '1200', count: 1 },
      ]);
      expect(all.currentYear).toEqual({
        year,
        totalsByCurrency: [
          { currency: 'EUR', total: '0.60', count: 3 },
          { currency: 'JPY', total: '1200', count: 1 },
        ],
      });

      const his = await ok(dashboardSchema, 'GET', `/dashboard?memberId=${tom}`);
      expect(his.byMember).toEqual(all.byMember.slice(1));
      expect(his.currentYear.totalsByCurrency[0]).toMatchObject({ total: '0.30', count: 1 });
      expect(his).toMatchObject({ visitCount: 1, recentActivity: [{}, {}, {}] });

      const period = await ok(dashboardSchema, 'GET', '/dashboard?from=2020-01-01&to=2020-12-31');
      expect(period).toMatchObject({
        visitCount: 1,
        totalsByCurrency: [{ currency: 'EUR', total: '1000.05', count: 1 }],
        byMember: [{ member: him, total: '1000.05' }],
      });
      expect(period.recentActivity.map(({ date }) => date)).toEqual(['2020-05-05', '2020-05-05']);
      const { months, series } = period.monthlySpending;
      expect([months.length, months[0], series[0]?.totals[4]]).toEqual([12, '2020-01', '1000.05']);
      // The current year is what it is, whatever the period.
      expect(period.currentYear).toEqual(all.currentYear);

      const wrong = await fails(400, 'GET', '/dashboard?from=2020-02-01&to=2020-01-01');
      expect(wrong.fields).toEqual(['to INVALID_VALUE']);
      const both = await ok(expenseSummarySchema, 'GET', '/expenses/summary?currency=EUR');
      expect(both.byMember).toEqual(all.byMember.slice(0, 2));
    });

    it('FAM-18: records a baby tooth, with its own name everywhere', async () => {
      const visit = await createVisit({
        familyMemberId: tom,
        treatments: [{ type: 'filling', toothNumbers: [55, 16] }],
      });
      expect(visit.treatments[0]?.toothNumbers).toEqual([16, 55]);
      const name = 'upper right second baby molar';
      const query = `memberId=${tom}`;
      expect((await ok(toothOverviewSchema, 'GET', `/teeth?${query}`)).items).toMatchObject([
        { toothNumber: 16, name: 'upper right first molar' },
        { toothNumber: 55, name },
      ]);
      const history = await ok(toothHistorySchema, 'GET', `/teeth/55/history?${query}`);
      expect(history).toMatchObject({ toothNumber: 55, name, totalItems: 1 });
      expect((await ok(visitPageSchema, 'GET', '/visits?toothNumber=55')).totalItems).toBe(1);
      const pdf = await call('GET', `/exports/dental-history?${query}`, undefined, 200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      const json = await ok(
        dentalHistoryExportSchema,
        'GET',
        `/exports/dental-history?format=json&${query}`,
      );
      expect(json.teeth.map((tooth) => tooth.name)).toContain(name);

      const wrong = { familyMemberId: tom, visitDate: '2026-12-01' };
      const treatments = [{ type: 'filling', toothNumbers: [56] }];
      expect((await fails(400, 'POST', '/visits', { ...wrong, treatments })).fields).toEqual([
        'treatments.0.toothNumbers.0 INVALID_TOOTH',
      ]);
    });

    it('FAM-6, FAM-8: an archived member keeps everything and gets nothing new', async () => {
      const visit = await createVisit({ familyMemberId: tom });
      const expense = await createExpense({ visitId: visit.id });
      const mine = await createExpense();
      await archiveTom();

      const path = `/visits/${visit.id}`;
      expect((await ok(visitDetailSchema, 'GET', path)).member.isArchived).toBe(true);
      expect((await ok(visitPageSchema, 'GET', `/visits?memberId=${tom}`)).totalItems).toBe(1);
      const { totalsByCurrency } = await ok(dashboardSchema, 'GET', '/dashboard');
      expect(totalsByCurrency).toMatchObject([{ total: '200.00' }]);

      const paid = { paymentDate: '2026-12-01', amount: '1', currency: 'EUR', category: 'crown' };
      for (const [method, address, body] of [
        ['POST', '/visits', { visitDate: '2026-12-01', familyMemberId: tom }],
        ['POST', '/expenses', { ...paid, familyMemberId: tom }],
        ['POST', '/expenses', { ...paid, visitId: visit.id }],
        ['PATCH', `/expenses/${mine.id}`, { familyMemberId: tom }],
        ['PATCH', `/expenses/${mine.id}`, { visitId: visit.id }],
      ] as const) {
        expect((await fails(409, method, address, body)).code).toBe('MEMBER_ARCHIVED');
      }

      // Corrections still work, also when a form sends the unchanged member along.
      const change = { notes: 'Corrected', familyMemberId: tom };
      expect((await ok(visitDetailSchema, 'PATCH', path, change)).notes).toBe('Corrected');
      await ok(expenseSchema, 'PATCH', `/expenses/${expense.id}`, { amount: '5' });
      await call('DELETE', path, undefined, 204);
      expect((await ok(expenseSchema, 'GET', `/expenses/${expense.id}`)).member.id).toBe(tom);
    });
  });

  describe('S8: access', () => {
    const PUBLIC = ['GET /health', 'POST /auth/google', 'POST /auth/refresh', 'POST /auth/logout'];

    async function endpoints(): Promise<[string, string][]> {
      const response = await request(app.getHttpServer())
        .get('/api/docs-json')
        .set('Host', 'localhost:3000');
      const { paths } = response.body as { paths: Record<string, object> };
      return Object.entries(paths).flatMap(([path, methods]) =>
        Object.keys(methods).map((method): [string, string] => [
          method,
          path.replace('{toothNumber}', '16').replace('{id}', UNKNOWN_ID),
        ]),
      );
    }

    it('every endpoint needs an access token, except four', async () => {
      const open: string[] = [];
      for (const [method, path] of await endpoints()) {
        const agent = request(app.getHttpServer());
        const response = await agent[method as 'get'](path).set('Host', 'localhost:3000');
        const { code } = response.body as { code?: string };
        if (code !== 'UNAUTHENTICATED') open.push(`${method.toUpperCase()} ${path.slice(7)}`);
      }
      // Refresh answers UNAUTHENTICATED too, but only after its own check of the Origin.
      expect(open.sort()).toEqual([...PUBLIC].sort());
    });

    it('FAM-15: another family sees and changes nothing', async () => {
      const visit = await createVisit({ notes: 'secret' });
      const clinic = await createClinic();
      const expense = await createExpense({ visitId: visit.id });
      const file = await createFile({ visitId: visit.id });
      const mine = authorization;
      try {
        authorization = await signIn(app, { sub: '222', email: 'ben@example.com' });
        for (const path of ['/visits', '/expenses', '/clinics', '/attachments']) {
          const list = (await call('GET', path, undefined, 200)).body as { totalItems: number };
          expect(list.totalItems, path).toBe(0);
        }
        expect((await call('GET', '/dashboard', undefined, 200)).body).toMatchObject({
          visitCount: 0,
          totalsByCurrency: [],
          byMember: [],
          currentYear: { totalsByCurrency: [] },
        });
        const total = await call('GET', `/dashboard?memberId=${self}`, undefined, 200);
        expect(total.body).toMatchObject({ visitCount: 0, byMember: [], recentActivity: [] });
        const history = `/exports/dental-history?memberId=${self}&format=json&includeNotes=true`;
        await fails(404, 'GET', history);
        for (const list of [
          '/visits',
          '/expenses',
          '/attachments',
          '/teeth',
          '/teeth/16/history',
        ]) {
          const { body } = await call('GET', `${list}?memberId=${self}`, undefined, 200);
          expect((body as { items: unknown[] }).items, list).toEqual([]);
        }
        for (const path of [
          `/visits/${visit.id}`,
          `/clinics/${clinic.id}`,
          `/expenses/${expense.id}`,
          `/attachments/${file.id}`,
        ]) {
          await fails(404, 'GET', path);
          await fails(404, 'PATCH', path, {});
          await fails(404, 'DELETE', path);
        }
        await fails(404, 'GET', `/attachments/${file.id}/content`);
        const { members } = await ok(familySchema, 'GET', '/families/me');
        const own = { familyMemberId: members[0]!.id };
        const paid = { paymentDate: '2026-12-01', amount: '1', currency: 'EUR', category: 'crown' };
        const visitDate = '2026-12-01';
        for (const [path, body, field] of [
          ['/visits', { visitDate, familyMemberId: self }, 'familyMemberId'],
          ['/visits', { visitDate, ...own, clinicId: clinic.id }, 'clinicId'],
          ['/expenses', { ...paid, familyMemberId: self }, 'familyMemberId'],
          ['/expenses', { ...paid, visitId: visit.id }, 'visitId'],
        ] as const) {
          expect((await fails(422, 'POST', path, body)).fields).toEqual([`${field} NOT_FOUND`]);
        }
        const theirs = await ok(visitDetailSchema, 'POST', '/visits', { visitDate, ...own });
        const change = await fails(422, 'PATCH', `/visits/${theirs.id}`, { familyMemberId: self });
        expect(change.fields).toEqual(['familyMemberId NOT_FOUND']);
        await call('DELETE', `/visits/${theirs.id}`, undefined, 204);
      } finally {
        authorization = mine;
      }
      expect((await ok(visitDetailSchema, 'GET', `/visits/${visit.id}`)).notes).toBe('secret');
    });
  });

  it('documents every endpoint in OpenAPI', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .set('Host', 'localhost:3000');
    const { paths } = response.body as {
      paths: Record<
        string,
        Record<string, { parameters?: { name: string }[]; requestBody?: object }>
      >;
    };
    const endpoints = Object.entries(paths).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => `${method.toUpperCase()} ${path.slice(7)}`),
    );

    expect(endpoints.sort()).toEqual(
      [
        'GET /attachments',
        'GET /attachments/{id}',
        'POST /attachments',
        'POST /auth/google',
        'POST /auth/logout',
        'POST /auth/refresh',
        'DELETE /attachments/{id}',
        'GET /attachments/{id}/content',
        'PATCH /attachments/{id}',
        'GET /auth/me',
        'GET /families/me',
        'PATCH /families/me',
        'GET /families/me/members',
        'POST /families/me/members',
        'GET /families/me/members/{id}',
        'PATCH /families/me/members/{id}',
        'DELETE /families/me/members/{id}',
        'POST /families/me/members/{id}/restore',
        'GET /clinics',
        'POST /clinics',
        'DELETE /clinics/{id}',
        'GET /clinics/{id}',
        'PATCH /clinics/{id}',
        'GET /dashboard',
        'GET /dentists',
        'GET /expenses',
        'POST /expenses',
        'GET /expenses/summary',
        'DELETE /expenses/{id}',
        'GET /expenses/{id}',
        'PATCH /expenses/{id}',
        'GET /exports/dental-history',
        'GET /health',
        'GET /teeth',
        'GET /teeth/{toothNumber}/history',
        'GET /visits',
        'POST /visits',
        'DELETE /visits/{id}',
        'GET /visits/{id}',
        'PATCH /visits/{id}',
      ].sort(),
    );
    expect(paths['/api/v1/visits']?.get?.parameters?.map(({ name }) => name)).toContain(
      'treatmentType',
    );
    const withoutBody = [
      '/api/v1/auth/refresh',
      '/api/v1/auth/logout',
      '/api/v1/families/me/members/{id}/restore',
    ];
    for (const [path, methods] of Object.entries(paths)) {
      if (withoutBody.includes(path)) continue;
      for (const method of ['post', 'patch']) {
        if (methods[method]) expect(methods[method].requestBody, path).toBeDefined();
      }
    }
    expect(JSON.stringify(paths['/api/v1/expenses']?.post?.requestBody)).toContain('"amount"');
  });
});
