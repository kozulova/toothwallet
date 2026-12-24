import { type Error as MongooseError, Types } from 'mongoose';
import { describe, expect, it } from 'vitest';

import { Database } from '../database.js';

// Validation needs no connection.
const { models } = new Database({ uri: 'mongodb://127.0.0.1:1/unused' });
const familyId = new Types.ObjectId();
const id = () => new Types.ObjectId();

const clinic = { familyId, name: 'Clinic', source: 'web' };
const visit = { familyId, familyMemberId: id(), visitDate: '2026-12-01', source: 'web' };
const expense = {
  familyId,
  familyMemberId: id(),
  paymentDate: '2026-12-01',
  amount: '120.50',
  currency: 'EUR',
  category: 'crown',
  source: 'web',
};
const attachment = {
  familyId,
  familyMemberId: id(),
  kind: 'xray',
  fileName: 'scan.png',
  mimeType: 'image/png',
  size: 1024,
  storageKey: 'owner/file',
};
const draft = {
  familyId,
  operationType: 'create_visit',
  payload: { visitDate: '2026-12-01' },
  expiresAt: new Date(),
};
const auditLog = {
  familyId,
  action: 'confirm',
  resourceType: 'dental_visit',
  resourceId: id(),
  operationStatus: 'succeeded',
  timestamp: new Date(),
};

const user = {
  email: 'Ann@Example.com',
  emailNormalized: 'ann@example.com',
  identities: [{ provider: 'google', providerId: '1234567890' }],
};
const session = { userId: id(), refreshTokenHash: 'a'.repeat(64), expiresAt: new Date() };

const family = { ownerUserId: id(), name: 'Novak' };
const member = { familyId: id(), firstName: 'Ann', relationship: 'child' };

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
    ['Clinic', clinic, ['familyId', 'name', 'source']],
    ['DentalVisit', visit, ['familyId', 'familyMemberId', 'visitDate', 'source']],
    [
      'Expense',
      expense,
      ['familyId', 'familyMemberId', 'paymentDate', 'amount', 'currency', 'category', 'source'],
    ],
    [
      'Attachment',
      attachment,
      ['familyId', 'familyMemberId', 'kind', 'fileName', 'mimeType', 'size', 'storageKey'],
    ],
    ['AgentDraft', draft, ['familyId', 'operationType', 'payload', 'expiresAt']],
    [
      'AgentAuditLog',
      auditLog,
      ['familyId', 'action', 'resourceType', 'operationStatus', 'timestamp'],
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
      visitWith({ type: 'filling', toothNumbers: [55, 37, 11, 36] }),
    ).treatments;

    expect(treatment?.toothSystem).toBe('FDI');
    expect([...(treatment?.toothNumbers ?? [])]).toEqual([11, 36, 37, 55]);
  });

  it('allows a treatment without a tooth', async () => {
    expect(await invalidPaths('DentalVisit', visitWith({ type: 'root_canal' }))).toEqual([]);
  });

  it.each([[[19]], [[0]], [[56]], [[16, 99]], [[16, 16]], [[16.5]], [['x']]])(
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

describe('users and sessions', () => {
  it('accepts valid ones, with safe defaults', async () => {
    expect(await invalidPaths('User', user)).toEqual([]);
    expect(await invalidPaths('Session', session)).toEqual([]);
    expect(new models.User(user)).toMatchObject({ isActive: true, name: null, avatarUrl: null });
    expect(new models.Session(session)).toMatchObject({ revokedAt: null, rotatedAt: null });
  });

  it.each<[string, object]>([
    ['email', { ...user, email: undefined }],
    ['emailNormalized', { ...user, emailNormalized: 'Ann@Example.com' }],
    ['emailNormalized', { ...user, emailNormalized: 'someone@example.com' }],
    ['avatarUrl', { ...user, avatarUrl: 'http://example.com/a.png' }],
    ['avatarUrl', { ...user, avatarUrl: 'javascript:alert(1)' }],
    ['identities', { ...user, identities: [] }],
    ['identities', { ...user, identities: [...user.identities, ...user.identities] }],
    ['identities.0.provider', { ...user, identities: [{ provider: 'facebook', providerId: '1' }] }],
    ['identities.0.providerId', { ...user, identities: [{ provider: 'google' }] }],
    ['password', { ...user, password: 'x' }],
    ['idToken', { ...user, idToken: 'x' }],
  ])('rejects a user with a wrong %s', async (path, fields) => {
    expect(await invalidPaths('User', fields)).toContain(path);
  });

  it.each<[string, object]>([
    ['userId', { ...session, userId: undefined }],
    ['expiresAt', { ...session, expiresAt: undefined }],
    ['refreshTokenHash', { ...session, refreshTokenHash: undefined }],
    // A raw token must never be stored.
    ['refreshTokenHash', { ...session, refreshTokenHash: 'eyJhbGciOiJIUzI1NiJ9.e30.x' }],
    ['previousTokenHash', { ...session, previousTokenHash: 'eyJhbGciOiJIUzI1NiJ9.e30.x' }],
    ['refreshToken', { ...session, refreshToken: 'x' }],
  ])('rejects a session with a wrong %s', async (path, fields) => {
    expect(await invalidPaths('Session', fields)).toContain(path);
  });
});

describe('families and members', () => {
  it('accepts a member with only a first name and a relationship', async () => {
    expect(await invalidPaths('Family', family)).toEqual([]);
    expect(await invalidPaths('FamilyMember', member)).toEqual([]);
    expect(await invalidPaths('FamilyMember', { ...member, archivedAt: new Date() })).toEqual([]);
    expect(new models.FamilyMember(member)).toMatchObject({
      lastName: null,
      dateOfBirth: null,
      archivedAt: null,
    });
  });

  it.each<[ModelName, string, object]>([
    ['Family', 'ownerUserId', { ...family, ownerUserId: undefined }],
    ['Family', 'name', { ...family, name: ' ' }],
    ['FamilyMember', 'familyId', { ...member, familyId: undefined }],
    ['FamilyMember', 'firstName', { ...member, firstName: ' ' }],
    ['FamilyMember', 'relationship', { ...member, relationship: 'cousin' }],
    ['FamilyMember', 'dateOfBirth', { ...member, dateOfBirth: '2026-02-30' }],
    ['FamilyMember', 'archivedAt', { ...member, relationship: 'self', archivedAt: new Date() }],
    // A member can never sign in, so there is no place for anything that would allow it.
    ['FamilyMember', 'email', { ...member, email: 'a@example.com' }],
    ['FamilyMember', 'identities', { ...member, identities: [] }],
  ])('rejects a %s with a wrong %s', async (model, path, fields) => {
    expect(await invalidPaths(model, fields)).toContain(path);
  });
});

describe('indexes', () => {
  const indexes = (model: ModelName) => models[model].schema.indexes();
  const keys = (model: ModelName) => indexes(model).map(([key]) => key);

  it('match the queries in docs/DATA_MODEL.md', () => {
    expect(keys('Clinic')).toEqual([{ familyId: 1, name: 1, _id: 1 }]);
    expect(keys('DentalVisit')).toEqual([
      { familyId: 1, visitDate: -1, _id: -1 },
      { familyId: 1, familyMemberId: 1, visitDate: -1, _id: -1 },
      { familyId: 1, clinicId: 1, visitDate: -1, _id: -1 },
      {
        familyId: 1,
        familyMemberId: 1,
        'treatments.toothNumbers': 1,
        visitDate: -1,
        _id: -1,
      },
    ]);
    expect(keys('Expense')).toEqual([
      { familyId: 1, paymentDate: -1, _id: -1 },
      { familyId: 1, familyMemberId: 1, paymentDate: -1, _id: -1 },
      { familyId: 1, currency: 1, paymentDate: -1, _id: -1 },
      { familyId: 1, visitId: 1 },
      { familyId: 1, clinicId: 1 },
    ]);
    expect(keys('Attachment')).toEqual([
      { familyId: 1, createdAt: -1, _id: -1 },
      { familyId: 1, familyMemberId: 1, createdAt: -1, _id: -1 },
      { familyId: 1, visitId: 1 },
      { familyId: 1, expenseId: 1 },
      { storageKey: 1 },
    ]);
    expect(keys('AgentAuditLog')).toEqual([{ familyId: 1, timestamp: -1 }]);
  });

  it('allow each identity and address once, and expire sessions', () => {
    const unique = expect.objectContaining({ unique: true }) as object;
    expect(indexes('User')).toEqual([
      [{ emailNormalized: 1 }, unique],
      [{ 'identities.provider': 1, 'identities.providerId': 1 }, unique],
    ]);
    expect(indexes('Session')).toEqual([
      [{ userId: 1 }, expect.anything()],
      [{ expiresAt: 1 }, expect.objectContaining({ expireAfterSeconds: 0 })],
    ]);
  });

  it('allow one family per user and one own profile per family', () => {
    expect(indexes('Family')).toEqual([
      [{ ownerUserId: 1 }, expect.objectContaining({ unique: true })],
    ]);
    expect(indexes('FamilyMember')).toEqual([
      [{ familyId: 1, createdAt: 1 }, expect.not.objectContaining({ unique: true })],
      [
        { familyId: 1 },
        expect.objectContaining({
          unique: true,
          partialFilterExpression: { relationship: 'self' },
        }),
      ],
    ]);
  });

  it('expires drafts at expiresAt', () => {
    expect(indexes('AgentDraft')).toEqual([
      [{ expiresAt: 1 }, expect.objectContaining({ expireAfterSeconds: 0 })],
    ]);
  });
});
