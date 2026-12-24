import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FileService } from '@toothwallet/application';
import { Database, seedSampleData } from '@toothwallet/database';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LocalFileStorage } from '../storage/local-file-storage.js';
import { backupName, createBackup, restoreBackup } from './backup.js';

const FAMILY = '000000000000000000000001';
const SESSION_ID = 'b'.repeat(24);
const NOW = new Date('2026-12-23T12:00:00Z');
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]);

describe('backup and restore', () => {
  let server: MongoMemoryReplSet;
  let database: Database;
  let empty: Database;
  let directory: string;
  let files: LocalFileStorage;
  let folder: string;

  beforeAll(async () => {
    server = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    database = new Database({ uri: server.getUri('original') });
    empty = new Database({ uri: server.getUri('empty') });
    for (const each of [database, empty]) {
      await each.open();
      await each.syncIndexes();
    }
  });
  afterAll(async () => {
    await database?.close();
    await empty?.close();
    await server?.stop();
  });

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'toothwallet-'));
    folder = join(directory, 'backups', 'one');
    files = new LocalFileStorage(join(directory, 'files'));
    await database.deleteAllRecords(FAMILY);
    await empty.deleteAllRecords(FAMILY);
    await empty.models.FamilyMember.deleteMany({});
    const familyMemberId = await database.ownProfile(FAMILY);
    await seedSampleData(database.repositories, { familyId: FAMILY, familyMemberId }, NOW);
    await new FileService(database.repositories, files).upload(
      { familyId: FAMILY, source: 'web' },
      { fileName: 'x-ray.png', declaredMimeType: 'image/png', content: PNG },
      { kind: 'xray', familyMemberId },
    );
  });
  afterEach(() => rm(directory, { recursive: true }));

  it('brings back exactly the same records and files on another computer', async () => {
    const saved = await createBackup(database, files, folder, NOW);
    const newFiles = new LocalFileStorage(join(directory, 'new-files'));
    const restored = await restoreBackup(empty, newFiles, folder);

    expect(restored).toEqual(saved);
    expect(restored).toMatchObject({ files: 1, problemFiles: 0 });
    // Exact text: types, IDs, timestamps, and amounts such as 120.50 with their zeros.
    const before = await database.readRecords();
    expect(await empty.readRecords()).toEqual(before);
    expect(before.expenses?.join()).toContain('$numberDecimal');

    const { storageKey } = JSON.parse(before.attachments![0]!) as { storageKey: string };
    expect(new Uint8Array((await newFiles.get(storageKey))!)).toEqual(PNG);
  });

  describe('with someone signed in', () => {
    beforeEach(async () => {
      const { id: userId } = await database.repositories.users.create({
        email: 'ann@example.com',
        name: 'Ann',
        avatarUrl: null,
        identity: { provider: 'google', providerId: '111' },
      });
      const family = await database.repositories.families.create({
        ownerUserId: userId,
        name: 'Novak',
      });
      await database.repositories.familyMembers.create(family.id, {
        firstName: 'Ann',
        relationship: 'self',
      });
      await database.repositories.sessions.create({
        id: SESSION_ID,
        userId,
        refreshTokenHash: 'a'.repeat(64),
        expiresAt: new Date(Date.now() + 60_000),
      });
    });
    afterEach(async () => {
      for (const each of [database, empty]) {
        await each.models.User.deleteMany({});
        await each.models.Session.deleteMany({});
        await each.models.Family.deleteMany({});
        await each.models.FamilyMember.deleteMany({});
      }
    });

    it('saves users but no sessions, and signs everyone out when restoring', async () => {
      await createBackup(database, files, folder, NOW);
      const names = await readdir(join(folder, 'records'));
      expect(names).toEqual(
        expect.arrayContaining(['users.jsonl', 'families.jsonl', 'family_members.jsonl']),
      );
      expect(names).not.toContain('sessions.jsonl');

      await restoreBackup(database, files, folder);
      expect(await database.repositories.sessions.findById(SESSION_ID)).toBeNull();
      expect(await database.models.User.countDocuments()).toBe(1);
      await restoreBackup(empty, files, folder);
      expect(await empty.readRecords()).toEqual(await database.readRecords());
    });

    it('keeps the users when a backup is older than sign-in', async () => {
      await createBackup(database, files, folder, NOW);
      const path = join(folder, 'backup.json');
      const manifest = JSON.parse(await readFile(path, 'utf8')) as { records: object };
      const { users, ...records } = manifest.records as Record<string, number>;
      expect(users).toBe(1);
      await writeFile(path, JSON.stringify({ ...manifest, records }));

      await restoreBackup(database, files, folder);
      expect(await database.models.User.countDocuments()).toBe(1);
    });
  });

  it('removes records that are not in the backup', async () => {
    await createBackup(database, files, folder, NOW);
    const before = await database.readRecords();
    await database.repositories.clinics.create(FAMILY, { name: 'Added later', source: 'web' });

    await restoreBackup(database, files, folder);
    expect(await database.readRecords()).toEqual(before);
  });

  it('is readable by the current user only', async () => {
    await createBackup(database, files, folder, NOW);
    expect((await stat(folder)).mode & 0o077).toBe(0);
    expect((await stat(join(folder, 'records', 'expenses.jsonl'))).mode & 0o077).toBe(0);
  });

  it('never overwrites another backup', async () => {
    await createBackup(database, files, folder, NOW);
    await expect(createBackup(database, files, folder, NOW)).rejects.toThrow('EEXIST');
  });

  it.each([
    ['is unfinished', 'backup.json', null, 'not a complete Toothwallet backup'],
    ['lacks records', 'records/visits', '', 'dental_visits has 0 of 8 records'],
    ['is of another format', 'backup.json', '{"format":2}', 'another version'],
  ])('changes nothing if the backup %s', async (_, file, content, message) => {
    await createBackup(database, files, folder, NOW);
    const before = await database.readRecords();
    const path = join(folder, file === 'records/visits' ? 'records/dental_visits.jsonl' : file);
    if (content === null) await rm(path);
    else await writeFile(path, content);

    await expect(restoreBackup(database, files, folder)).rejects.toThrow(message);
    expect(await database.readRecords()).toEqual(before);
  });

  it('keeps the old records if MongoDB refuses one of the new ones', async () => {
    await createBackup(database, files, folder, NOW);
    const before = await database.readRecords();
    const path = join(folder, 'records', 'expenses.jsonl');
    const lines = (await readFile(path, 'utf8')).split('\n').filter(Boolean);
    lines[1] = lines[0]!;
    await writeFile(path, lines.join('\n'));

    await expect(restoreBackup(database, files, folder)).rejects.toThrow('duplicate key');
    expect(await database.readRecords()).toEqual(before);
  });

  it('reports files that are missing', async () => {
    const { attachments } = await database.readRecords();
    await files.delete((JSON.parse(attachments![0]!) as { storageKey: string }).storageKey);
    expect(await createBackup(database, files, folder, NOW)).toMatchObject({
      files: 0,
      problemFiles: 1,
    });
  });

  it('names backups by local date and time', () => {
    expect(backupName(new Date(2026, 0, 5, 9, 7, 3))).toBe('toothwallet-2026-01-05-090703');
  });
});
