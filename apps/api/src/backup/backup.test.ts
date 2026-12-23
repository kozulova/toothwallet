import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FileService } from '@toothwallet/application';
import { Database, seedSampleData } from '@toothwallet/database';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LocalFileStorage } from '../storage/local-file-storage.js';
import { backupName, createBackup, restoreBackup } from './backup.js';

const OWNER = '000000000000000000000001';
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
    await database.deleteAllRecords(OWNER);
    await empty.deleteAllRecords(OWNER);
    await seedSampleData(database.repositories, OWNER, NOW);
    await new FileService(database.repositories, files).upload(
      { ownerId: OWNER, source: 'web' } as never,
      { fileName: 'x-ray.png', declaredMimeType: 'image/png', content: PNG },
      { kind: 'xray' },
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

  it('removes records that are not in the backup', async () => {
    await createBackup(database, files, folder, NOW);
    const before = await database.readRecords();
    await database.repositories.clinics.create(OWNER, { name: 'Added later', source: 'web' });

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
