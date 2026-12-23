import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { FileStorage } from '@toothwallet/application';
import type { Database, RecordLines } from '@toothwallet/database';
import { PRODUCT } from '@toothwallet/shared';
import * as z from 'zod';

import { LocalFileStorage } from '../storage/local-file-storage.js';

const FORMAT = 1;
const MANIFEST = 'backup.json';

const manifestSchema = z.object({
  product: z.literal(PRODUCT.name),
  format: z.literal(FORMAT),
  createdAt: z.string(),
  /** How many records of each kind there must be. */
  records: z.record(z.string().regex(/^\w+$/), z.number().int().nonnegative()),
});

/** The part of a file's record that is needed here. Numbers look like {"$numberInt":"512"}. */
const attachmentSchema = z.object({
  storageKey: z.string(),
  mimeType: z.string(),
  size: z.record(z.string(), z.string()).transform((value) => Number(Object.values(value)[0])),
});

export interface BackupSummary {
  folder: string;
  records: number;
  files: number;
  /** Files that have a record, but are missing or do not have the recorded size. */
  problemFiles: number;
}

/**
 * Saves all records and their files in a new folder:
 *
 *   backup.json               What the backup must contain. Written last, so it is only there if
 *                             the backup is complete
 *   records/<kind>.jsonl      One record per line, as MongoDB Extended JSON
 *   files/<owner>/<id>        The uploaded files
 */
export async function createBackup(
  database: Database,
  files: FileStorage,
  folder: string,
  now: Date,
): Promise<BackupSummary> {
  await mkdir(dirname(folder), { recursive: true, mode: 0o700 });
  // Fails if the folder exists, so a backup never overwrites another one.
  await mkdir(folder, { mode: 0o700 });
  await mkdir(join(folder, 'records'), { mode: 0o700 });

  const records = await database.readRecords();
  for (const [name, lines] of Object.entries(records)) {
    await write(recordFile(folder, name), lines.map((line) => `${line}\n`).join(''));
  }

  const copied = await copyFiles(records, files, filesOf(folder));
  const manifest: z.infer<typeof manifestSchema> = {
    product: PRODUCT.name,
    format: FORMAT,
    createdAt: now.toISOString(),
    records: Object.fromEntries(
      Object.entries(records).map(([name, lines]) => [name, lines.length]),
    ),
  };
  await write(join(folder, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
  return { folder, records: count(records), ...copied };
}

/**
 * Replaces all records with those of a backup. The backup is read and checked completely before
 * anything changes. Files are only added: names are random, so they never replace one another.
 */
export async function restoreBackup(
  database: Database,
  files: FileStorage,
  folder: string,
): Promise<BackupSummary> {
  const manifest = await readManifest(folder);
  const records: RecordLines = {};
  for (const [name, expected] of Object.entries(manifest.records)) {
    const lines = (await readFile(recordFile(folder, name), 'utf8')).split('\n').filter(Boolean);
    if (lines.length !== expected) {
      throw new Error(`The backup is damaged: ${name} has ${lines.length} of ${expected} records.`);
    }
    records[name] = lines;
  }

  const copied = await copyFiles(records, filesOf(folder), files);
  await database.replaceRecords(records);
  return { folder, records: count(records), ...copied };
}

/** "toothwallet-2026-12-23-181500", in the time zone of this computer. */
export function backupName(now: Date): string {
  const parts = [now.getFullYear(), now.getMonth() + 1, now.getDate()];
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()];
  const text = (values: number[], separator: string) =>
    values.map((value) => String(value).padStart(2, '0')).join(separator);
  return `toothwallet-${text(parts, '-')}-${text(time, '')}`;
}

async function readManifest(folder: string): Promise<z.infer<typeof manifestSchema>> {
  const text = await readFile(join(folder, MANIFEST), 'utf8').catch(() => {
    throw new Error(`This folder is not a complete Toothwallet backup: ${folder}`);
  });
  const manifest = manifestSchema.safeParse(JSON.parse(text));
  if (!manifest.success) throw new Error('This backup was made by another version of Toothwallet.');
  return manifest.data;
}

async function copyFiles(records: RecordLines, from: FileStorage, to: FileStorage) {
  let files = 0;
  let problemFiles = 0;
  for (const line of records.attachments ?? []) {
    const { storageKey, mimeType, size } = attachmentSchema.parse(JSON.parse(line));
    const content = await from.get(storageKey);
    if (content?.byteLength !== size) problemFiles += 1;
    if (!content) continue;

    files += 1;
    if (!(await to.get(storageKey))) await to.put(storageKey, content, mimeType);
  }
  return { files, problemFiles };
}

const filesOf = (folder: string) => new LocalFileStorage(join(folder, 'files'));
const recordFile = (folder: string, name: string) => join(folder, 'records', `${name}.jsonl`);
const write = (path: string, text: string) => writeFile(path, text, { flag: 'wx', mode: 0o600 });
const count = (records: RecordLines) =>
  Object.values(records).reduce((total, lines) => total + lines.length, 0);
