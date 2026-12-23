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
  problemSchema,
  toothHistorySchema,
  toothOverviewSchema,
  visitDetailSchema,
  visitPageSchema,
} from '@toothwallet/shared';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ZodType } from 'zod';

import { createApp } from './create-app.js';

const UNKNOWN_ID = 'ffffffffffffffffffffffff';

describe('REST API records', () => {
  let replicaSet: MongoMemoryReplSet;
  let app: NestExpressApplication;
  /** A second connection, to prepare data that has no endpoint yet. */
  let database: Database;
  let owner: string;
  let directory: string;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    directory = await mkdtemp(join(tmpdir(), 'toothwallet-'));
    const env = parseEnv(apiEnvSchema, {
      ATTACHMENTS_DIR: directory,
      MONGODB_URI: replicaSet.getUri('toothwallet-test'),
      LOG_LEVEL: 'silent',
    });
    owner = env.LOCAL_OWNER_ID;
    database = new Database({ uri: env.MONGODB_URI });
    await database.open();
    await database.syncIndexes();
    app = await createApp(env);
    await app.init();
    await vi.waitFor(() => call('GET', '/health', undefined, 200), 10_000);
  });

  afterAll(async () => {
    await app?.close();
    await database?.close();
    await replicaSet?.stop();
    if (directory) await rm(directory, { recursive: true });
  });

  beforeEach(async () => {
    await database.deleteAllRecords(owner);
    await rm(join(directory, owner), { recursive: true, force: true });
  });

  async function call(method: string, path: string, body: unknown, status: number) {
    const verb = method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete';
    const agent = request(app.getHttpServer());
    const response = await agent[verb](`/api/v1${path}`)
      .set('Host', 'localhost:3000')
      .send(body as object | undefined);
    expect(response.status, `${method} ${path}: ${response.text}`).toBe(status);
    expect(response.text ?? '').not.toMatch(/ownerId|storageKey|"_id"/);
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
    ok(visitDetailSchema, 'POST', '/visits', { visitDate: '2026-12-01', ...fields });
  const createExpense = (fields: Partial<CreateExpenseInput> = {}) =>
    ok(expenseSchema, 'POST', '/expenses', {
      paymentDate: '2026-12-01',
      amount: '100',
      currency: 'EUR',
      category: 'crown',
      ...fields,
    });
  const createFile = (fields: { visitId?: string; expenseId?: string }, storageKey = 'key') =>
    database.repositories.attachments.create(owner, {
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
        fields: ['visitDate REQUIRED', 'userId INVALID_VALUE'],
      });
      expect((await fails(400, 'POST', '/visits', { visitDate: '2999-01-01' })).fields).toEqual([
        'visitDate DATE_IN_FUTURE',
      ]);
      expect(
        await fails(422, 'POST', '/visits', { visitDate: '2026-12-01', clinicId: UNKNOWN_ID }),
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

      expect((await ok(toothOverviewSchema, 'GET', '/teeth')).items).toEqual([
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

      const history = await ok(toothHistorySchema, 'GET', '/teeth/16/history');
      expect(history).toMatchObject({ toothNumber: 16, totalItems: 2 });
      expect(history.items.map(({ treatments }) => treatments.map(({ type }) => type))).toEqual([
        ['crown'],
        ['root_canal'],
      ]);
      expect((await fails(400, 'GET', '/teeth/19/history')).fields).toEqual([' INVALID_TOOTH']);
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
        .set('Host', 'localhost:3000');
      for (const [name, value] of Object.entries(fields)) void upload.field(name, value);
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

    const storedFiles = () => readdir(join(directory, owner)).catch(() => []);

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
        .set('Host', 'localhost:3000')
        .field('kind', 'photo');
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

      const path = '/exports/dental-history?format=json';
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
      const path = '/exports/dental-history?format=json';

      const full = await ok(dentalHistoryExportSchema, 'GET', path);
      expect(full.visits[0]?.files).toHaveLength(2);
      expect(full.otherExpenses?.[0]?.files).toEqual([{ fileName: 'scan.png', kind: 'xray' }]);

      const short = await ok(dentalHistoryExportSchema, 'GET', `${path}&includeExpenses=false`);
      expect(short.visits[0]?.files).toHaveLength(1);
    });

    it('PDF-1: is a PDF unless JSON is requested', async () => {
      await createVisit();
      const response = await call('GET', '/exports/dental-history?name=Sam', undefined, 200);

      expect(response.headers).toMatchObject({
        'content-type': 'application/pdf',
        'cache-control': 'no-store',
        'content-disposition': expect.stringMatching(
          /^attachment; filename=toothwallet-history-\d{4}-\d\d-\d\d\.pdf$/,
        ),
      });
      expect((response.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
      const { fields } = await fails(400, 'GET', '/exports/dental-history?format=docx');
      expect(fields).toEqual(['format INVALID_VALUE']);
    });

    it('downloads JSON as a file', async () => {
      const response = await call('GET', '/exports/dental-history?format=json', undefined, 200);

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
        .set({ Host: 'localhost:3000', 'Content-Type': 'application/json' })
        .send('{"name":');
      expect(response.status).toBe(400);
      expect(problemSchema.parse(response.body).code).toBe('VALIDATION_ERROR');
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
        'DELETE /attachments/{id}',
        'GET /attachments/{id}/content',
        'PATCH /attachments/{id}',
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
    for (const [path, methods] of Object.entries(paths)) {
      for (const method of ['post', 'patch']) {
        if (methods[method]) expect(methods[method].requestBody, path).toBeDefined();
      }
    }
    expect(JSON.stringify(paths['/api/v1/expenses']?.post?.requestBody)).toContain('"amount"');
  });
});
