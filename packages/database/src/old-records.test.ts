import type { Repositories } from '@toothwallet/application';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { Database, OldRecordsError } from './database.js';
import { seedSampleData } from './seed.js';
import { FAMILY, OTHER_FAMILY, startTestDatabase } from './test-database.test-support.js';

const NOW = new Date('2026-12-23T12:00:00Z');
const RECORDS = ['clinics', 'dental_visits', 'expenses', 'attachments', 'agent_audit_logs'];

describe('records from before families existed', () => {
  let database: Database;
  let stop: () => Promise<void>;
  let repositories: Repositories;

  beforeAll(async () => {
    ({ database, stop } = await startTestDatabase());
    ({ repositories } = database);
  });
  afterAll(() => stop?.());
  beforeEach(async () => {
    const { User, Session, Family, FamilyMember, ...records } = database.models;
    expect([User, Session, Family]).toHaveLength(3);
    for (const model of Object.values({ FamilyMember, ...records })) {
      await collection(model.collection.collectionName).deleteMany({});
    }
  });

  const collection = (name: string) => database.models.Clinic.db.collection(name);

  /** Sample data as the previous version stored it. Returns the same records as they must become. */
  async function saveOldRecords(familyId = FAMILY) {
    const familyMemberId = await database.ownProfile(familyId);
    await seedSampleData(repositories, { familyId, familyMemberId }, NOW);
    await repositories.attachments.create(familyId, {
      familyMemberId,
      kind: 'xray',
      visitId: null,
      expenseId: null,
      fileName: 'x.png',
      mimeType: 'image/png',
      size: 1,
      storageKey: `${familyId}/key`,
    });
    await repositories.agentAuditLogs.append(familyId, {
      action: 'confirm',
      resourceType: 'clinic',
      resourceId: null,
      operationStatus: 'succeeded',
      timestamp: NOW,
    });
    return familyMemberId;
  }

  async function makeOld() {
    for (const name of [...RECORDS, 'agent_drafts']) {
      await collection(name).updateMany(
        {},
        { $rename: { familyId: 'ownerId' }, $unset: { familyMemberId: '' } },
      );
    }
  }

  /** The order of fields has no meaning. */
  const sorted = async () => {
    const records = await database.readRecords();
    return Object.fromEntries(
      Object.entries(records).map(([name, lines]) => [
        name,
        lines.map((line) => Object.entries(JSON.parse(line) as object).sort()),
      ]),
    );
  };

  it('are converted without losing or changing anything', async () => {
    await saveOldRecords();
    await saveOldRecords(OTHER_FAMILY);
    const expected = await sorted();
    await makeOld();
    expect(await sorted()).not.toEqual(expected);
    expect(await database.hasOldRecords()).toBe(true);

    expect(await database.convertOldRecords()).toBe(2 * (8 + 11 + 1));

    expect(await sorted()).toEqual(expected);
    expect(await database.hasOldRecords()).toBe(false);
    expect(await database.convertOldRecords()).toBe(0);
    expect(await sorted()).toEqual(expected);
  });

  it('get a profile for now if nobody has signed in yet', async () => {
    await saveOldRecords();
    await makeOld();
    await collection('family_members').deleteMany({});

    await database.convertOldRecords();
    const profile = await repositories.familyMembers.findOwner(FAMILY);
    expect(profile).toMatchObject({ firstName: 'Me', relationship: 'self', archivedAt: null });
    const visits = await repositories.visits.list(FAMILY, {}, { page: 1, pageSize: 20 });
    expect(new Set(visits.items.map(({ familyMemberId }) => familyMemberId))).toEqual(
      new Set([profile!.id]),
    );
  });

  it('drops drafts that wait for an answer, because they name nobody', async () => {
    for (const status of ['pending', 'confirmed']) {
      const draft = await repositories.agentDrafts.create(FAMILY, {
        operationType: 'create_visit',
        payload: {},
        missingFields: [],
        expiresAt: new Date(Date.now() + 60_000),
      });
      if (status === 'confirmed') {
        await repositories.agentDrafts.confirm(FAMILY, draft.id, new Date(), new Date());
      }
    }
    await makeOld();
    await database.convertOldRecords();
    const drafts = await collection('agent_drafts').find({}).toArray();
    expect(drafts.map(({ status }) => status as string)).toEqual(['confirmed']);
  });

  it('stay as they were if converting fails', async () => {
    await saveOldRecords();
    await makeOld();
    const before = await sorted();
    // The attachments come last, and a refused change there must undo all others.
    const { db } = database.models.Clinic.db;
    await db!.command({
      collMod: 'attachments',
      validator: { familyId: { $exists: false } },
    });
    await expect(database.convertOldRecords()).rejects.toThrow('Document failed validation');
    await db!.command({ collMod: 'attachments', validator: {} });
    expect(await sorted()).toEqual(before);
  });

  it('are not opened by an application, which would seem to have lost them', async () => {
    await saveOldRecords();
    await makeOld();
    const { host, port, name } = database.models.Clinic.db;
    const errors: unknown[] = [];
    let connected = 0;
    const app = new Database({
      uri: `mongodb://${host}:${port}/${name}?directConnection=true`,
      onConnected: () => (connected += 1),
      onConnectionError: (error) => errors.push(error),
    });

    await expect(app.tryOpen()).rejects.toThrow('pnpm db:migrate');
    await expect(app.openOrExplain()).rejects.toThrow(OldRecordsError);
    app.connect();
    await expect.poll(() => errors.length, { timeout: 5_000 }).toBeGreaterThan(0);
    expect(errors[0]).toBeInstanceOf(OldRecordsError);
    expect(await app.isAvailable()).toBe(false);

    // It continues by itself once they are converted.
    await database.convertOldRecords();
    await expect.poll(() => connected, { timeout: 10_000 }).toBe(1);
    expect(await app.isAvailable()).toBe(true);
    await app.close();
  }, 20_000);

  it('can be restored from an old backup', async () => {
    await saveOldRecords();
    const expected = await sorted();
    await makeOld();
    const newer = ['family_members', 'families', 'users'];
    const old = Object.fromEntries(
      Object.entries(await database.readRecords()).filter(([name]) => !newer.includes(name)),
    );

    await database.replaceRecords(old);
    expect(await database.hasOldRecords()).toBe(false);
    expect(await sorted()).toEqual(expected);
  });
});
