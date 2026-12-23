import { type Error as MongooseError, Types } from 'mongoose';
import { describe, expect, it } from 'vitest';

import { Database } from '../database.js';

// Validation needs no connection.
const { models } = new Database({ uri: 'mongodb://127.0.0.1:1/unused' });
const ownerId = new Types.ObjectId();
const id = () => new Types.ObjectId();

const clinic = { ownerId, name: 'Clinic', source: 'web' };
const visit = { ownerId, visitDate: '2026-12-01', source: 'web' };
const expense = {
  ownerId,
  paymentDate: '2026-12-01',
  amount: '120.50',
  currency: 'EUR',
  category: 'crown',
  source: 'web',
};
const attachment = {
  ownerId,
  kind: 'xray',
  fileName: 'scan.png',
  mimeType: 'image/png',
  size: 1024,
  storageKey: 'owner/file',
};
const draft = {
  ownerId,
  operationType: 'create_visit',
  payload: { visitDate: '2026-12-01' },
  expiresAt: new Date(),
};
const auditLog = {
  ownerId,
  action: 'confirm',
  resourceType: 'dental_visit',
  resourceId: id(),
  operationStatus: 'succeeded',
  timestamp: new Date(),
};

type ModelName = keyof typeof models;

/** Paths that fail validation. Unknown fields fail while the document is created. */
async function invalidPaths(model: ModelName, fields: object): Promise<string[]> {
  try {
    await new (models[model] as typeof models.Clinic)(fields).validate();
    return [];
  } catch (error) {
    const { errors, path } = error as MongooseError.ValidationError & { path?: string };
    return errors ? Object.keys(errors) : [String(path)];
  }
}

const visitWith = (treatment: object) => ({ ...visit, treatments: [treatment] });

describe('valid documents', () => {
  it.each<[ModelName, object]>([
    ['Clinic', clinic],
    ['DentalVisit', visit],
    ['Expense', expense],
    ['Attachment', attachment],
    ['AgentDraft', draft],
    ['AgentAuditLog', auditLog],
  ])('%s accepts its required fields alone', async (model, fields) => {
    expect(await invalidPaths(model, fields)).toEqual([]);
  });
});

describe('required fields', () => {
  it.each<[ModelName, object, string[]]>([
    ['Clinic', clinic, ['ownerId', 'name', 'source']],
    ['DentalVisit', visit, ['ownerId', 'visitDate', 'source']],
    ['Expense', expense, ['ownerId', 'paymentDate', 'amount', 'currency', 'category', 'source']],
    ['Attachment', attachment, ['ownerId', 'kind', 'fileName', 'mimeType', 'size', 'storageKey']],
    ['AgentDraft', draft, ['ownerId', 'operationType', 'payload', 'expiresAt']],
    [
      'AgentAuditLog',
      auditLog,
      ['ownerId', 'action', 'resourceType', 'operationStatus', 'timestamp'],
    ],
  ])('%s', async (model, fields, required) => {
    for (const field of required) {
      expect(await invalidPaths(model, { ...fields, [field]: undefined })).toContain(field);
    }
  });
});

describe('invalid payloads', () => {
  it.each<[string, ModelName, object, string]>([
    ['an unknown field', 'Clinic', { ...clinic, rating: 5 }, 'rating'],
    ['a blank name', 'Clinic', { ...clinic, name: '   ' }, 'name'],
    ['a name that is too long', 'Clinic', { ...clinic, name: 'x'.repeat(121) }, 'name'],
    ['an object as text', 'Clinic', { ...clinic, name: { $ne: null } }, 'name'],
    ['an unknown source', 'Clinic', { ...clinic, source: 'import' }, 'source'],
    ['an impossible date', 'DentalVisit', { ...visit, visitDate: '2026-02-30' }, 'visitDate'],
    ['a malformed reference', 'DentalVisit', { ...visit, clinicId: 'abc' }, 'clinicId'],
    ['a dentist without a name', 'DentalVisit', { ...visit, dentist: {} }, 'dentist.name'],
    ['an unknown category', 'Expense', { ...expense, category: 'food' }, 'category'],
    ['an executable file', 'Attachment', { ...attachment, mimeType: 'text/html' }, 'mimeType'],
    ['an empty file', 'Attachment', { ...attachment, size: 0 }, 'size'],
    ['a fractional size', 'Attachment', { ...attachment, size: 1.5 }, 'size'],
    ['an unknown operation', 'AgentDraft', { ...draft, operationType: 'drop' }, 'operationType'],
    ['a payload that is a list', 'AgentDraft', { ...draft, payload: [] }, 'payload'],
    ['an unknown status', 'AgentDraft', { ...draft, status: 'done' }, 'status'],
    ['record contents in the audit log', 'AgentAuditLog', { ...auditLog, notes: 'x' }, 'notes'],
  ])('rejects %s', async (_, model, fields, path) => {
    expect(await invalidPaths(model, fields)).toContain(path);
  });

  it('rejects more than 30 treatments', async () => {
    const treatments = Array.from({ length: 31 }, () => ({ type: 'filling' }));

    expect(await invalidPaths('DentalVisit', { ...visit, treatments })).toContain('treatments');
  });

  it('EXP-9: rejects an expense with both a visit and a clinic', async () => {
    const both = { ...expense, visitId: id(), clinicId: id() };

    expect(await invalidPaths('Expense', both)).toEqual(['clinicId']);
  });

  it('ATT-3: rejects a file linked to both a visit and an expense', async () => {
    const both = { ...attachment, visitId: id(), expenseId: id() };

    expect(await invalidPaths('Attachment', both)).toEqual(['expenseId']);
  });
});

describe('TTH-1: treatments', () => {
  it('stores the tooth system and sorts tooth numbers', () => {
    const [treatment] = new models.DentalVisit(
      visitWith({ type: 'filling', toothNumbers: [37, 11, 36] }),
    ).treatments;

    expect(treatment?.toothSystem).toBe('FDI');
    expect([...(treatment?.toothNumbers ?? [])]).toEqual([11, 36, 37]);
  });

  it('allows a treatment without a tooth', async () => {
    expect(await invalidPaths('DentalVisit', visitWith({ type: 'root_canal' }))).toEqual([]);
  });

  it.each([[[19]], [[0]], [[51]], [[16, 99]], [[16, 16]], [[16.5]], [['x']]])(
    'rejects tooth numbers %j',
    async (toothNumbers) => {
      const paths = await invalidPaths('DentalVisit', visitWith({ type: 'filling', toothNumbers }));
      expect(paths.join()).toContain('treatments.0.toothNumbers');
    },
  );

  it('rejects another tooth system', async () => {
    const universal = visitWith({ type: 'filling', toothSystem: 'UNIVERSAL' });

    expect(await invalidPaths('DentalVisit', universal)).toContain('treatments.0.toothSystem');
  });

  it('needs a description for "other"', async () => {
    expect(await invalidPaths('DentalVisit', visitWith({ type: 'other' }))).toContain(
      'treatments.0.description',
    );
    const described = visitWith({ type: 'other', description: 'Night guard' });
    expect(await invalidPaths('DentalVisit', described)).toEqual([]);
  });
});

describe('EXP-4: amounts and currencies', () => {
  it.each([
    ['120.50', 'EUR'],
    ['1200', 'JPY'],
    ['12.500', 'KWD'],
  ])('accepts %s %s', async (amount, currency) => {
    expect(await invalidPaths('Expense', { ...expense, amount, currency })).toEqual([]);
  });

  it.each([
    ['0.00', 'EUR'],
    ['-1.00', 'EUR'],
    ['1.005', 'EUR'],
    ['1.5', 'EUR'],
    ['1200.00', 'JPY'],
    ['NaN', 'EUR'],
    ['Infinity', 'EUR'],
    ['abc', 'EUR'],
    // A JavaScript number may already have lost precision.
    [0.1 + 0.2, 'EUR'],
    [120, 'JPY'],
  ])('rejects %s %s', async (amount, currency) => {
    expect(await invalidPaths('Expense', { ...expense, amount, currency })).toContain('amount');
  });

  it.each(['eur', 'EURO', 'XXX', ''])('rejects currency "%s"', async (currency) => {
    expect(await invalidPaths('Expense', { ...expense, currency })).toContain('currency');
  });
});

describe('indexes', () => {
  const indexes = (model: ModelName) => models[model].schema.indexes();
  const keys = (model: ModelName) => indexes(model).map(([key]) => key);

  it('match the queries in docs/DATA_MODEL.md', () => {
    expect(keys('Clinic')).toEqual([{ ownerId: 1, name: 1, _id: 1 }]);
    expect(keys('DentalVisit')).toEqual([
      { ownerId: 1, visitDate: -1, _id: -1 },
      { ownerId: 1, clinicId: 1, visitDate: -1, _id: -1 },
      { ownerId: 1, 'treatments.toothNumbers': 1, visitDate: -1, _id: -1 },
    ]);
    expect(keys('Expense')).toEqual([
      { ownerId: 1, paymentDate: -1, _id: -1 },
      { ownerId: 1, currency: 1, paymentDate: -1, _id: -1 },
      { ownerId: 1, visitId: 1 },
      { ownerId: 1, clinicId: 1 },
    ]);
    expect(keys('Attachment')).toEqual([
      { ownerId: 1, createdAt: -1, _id: -1 },
      { ownerId: 1, visitId: 1 },
      { ownerId: 1, expenseId: 1 },
      { storageKey: 1 },
    ]);
    expect(keys('AgentAuditLog')).toEqual([{ ownerId: 1, timestamp: -1 }]);
  });

  it('expires drafts at expiresAt', () => {
    expect(indexes('AgentDraft')).toEqual([
      [{ expiresAt: 1 }, expect.objectContaining({ expireAfterSeconds: 0 })],
    ]);
  });
});
