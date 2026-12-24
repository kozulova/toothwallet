import type { DatabaseProbe, Repositories, UnitOfWork } from '@toothwallet/application';
import { type Connection, type Model, Mongoose, Types } from 'mongoose';

import { readRecords, type RecordLines, replaceRecords } from './backup.js';
import { createModels, type Models } from './models.js';
import { convertOldRecords, hasOldRecords, PLACEHOLDER_NAME } from './old-records.js';
import { createRepositories } from './repositories/index.js';

const RETRY_DELAY_MS = 3_000;
const SERVER_SELECTION_TIMEOUT_MS = 3_000;
const PING_TIMEOUT_MS = 2_000;

/** For what works with every collection, whatever its fields are. */
type AnyModel = Model<Record<string, unknown>>;

export interface DatabaseOptions {
  uri: string;
  onConnected?: () => void;
  /** Called for every failed attempt. The next attempt follows automatically. */
  onConnectionError?: (error: unknown) => void;
}

/** The records must be converted before anything may read or change them. */
export class OldRecordsError extends Error {
  override readonly name = 'OldRecordsError';

  constructor() {
    super(
      'Your records are from an older version of Toothwallet. Nothing is lost.\n' +
        'Convert them once with: pnpm db:migrate',
    );
  }
}

/**
 * The MongoDB connection of one process.
 *
 * `connect` returns immediately and keeps trying in the background, so the API and the MCP server
 * can start before MongoDB does and report the problem instead of crashing.
 */
export class Database implements DatabaseProbe, UnitOfWork {
  readonly repositories: Repositories;
  /** For tests and commands. Applications use `repositories`. */
  readonly models: Models;
  private readonly connection: Connection;
  private readonly mongoose = new Mongoose();
  private retryTimer: NodeJS.Timeout | undefined;
  private attempt: Promise<void> | undefined;
  private closed = false;

  constructor(private readonly options: DatabaseOptions) {
    // Lets queries inside `run` join the transaction without passing a session around.
    this.mongoose.set('transactionAsyncLocalStorage', true);
    // Fail at once while disconnected instead of queueing queries.
    this.mongoose.set('bufferCommands', false);
    // Indexes are created by an explicit command, not by every process that starts.
    this.mongoose.set('autoIndex', false);
    this.mongoose.set('autoCreate', false);
    // Query filters cannot contain operators unless a repository marks them as trusted.
    this.mongoose.set('sanitizeFilter', true);
    this.connection = this.mongoose.createConnection();
    this.models = createModels(this.connection);
    this.repositories = createRepositories(this.models);
  }

  /**
   * Connects once. Rejects if MongoDB cannot be reached, and with an OldRecordsError if the records
   * must be converted first. Otherwise they would seem to be gone, and new ones would be mixed in.
   */
  async open({ allowOldRecords = false } = {}): Promise<void> {
    await this.connection.openUri(this.options.uri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    });
    if (allowOldRecords || !(await this.hasOldRecords())) return;
    await this.connection.close();
    throw new OldRecordsError();
  }

  /** For commands: explains to a person what to do. */
  async openOrExplain(options?: { allowOldRecords?: boolean }): Promise<void> {
    await this.open(options).catch((error: unknown) => {
      if (error instanceof OldRecordsError) throw error;
      throw new Error('MongoDB is not reachable. Start it with "pnpm db:up".', { cause: error });
    });
  }

  hasOldRecords(): Promise<boolean> {
    return hasOldRecords(this.connection);
  }

  /** Converts the records of an older version. If anything fails, they stay as they were. */
  async convertOldRecords(): Promise<number> {
    for (const model of this.allModels()) await model.createCollection();
    const assigned = await this.connection.transaction((session) =>
      convertOldRecords(this.connection, session),
    );
    await this.syncIndexes();
    return assigned;
  }

  /** Returns whether it is connected now. Rejects only if the records must be converted first. */
  async tryOpen(): Promise<boolean> {
    try {
      await this.open();
      return true;
    } catch (error) {
      if (error instanceof OldRecordsError) throw error;
      return false;
    }
  }

  /** Connects in the background and retries until it works. */
  connect(): void {
    if (this.closed || this.attempt) return;
    this.attempt = this.tryConnect().finally(() => {
      this.attempt = undefined;
    });
  }

  async isAvailable(): Promise<boolean> {
    if (this.connection.readyState !== this.mongoose.ConnectionStates.connected) return false;

    try {
      await this.connection.db?.admin().command({ ping: 1 }, { timeoutMS: PING_TIMEOUT_MS });
      return true;
    } catch {
      return false;
    }
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    return this.connection.transaction(() => work());
  }

  /** Creates missing collections and indexes, and removes indexes that are no longer defined. */
  async syncIndexes(): Promise<void> {
    for (const model of this.allModels()) {
      await model.createCollection();
      await model.syncIndexes();
    }
  }

  async hasRecords(familyId: string): Promise<boolean> {
    for (const model of this.recordModels()) {
      if (await model.exists({ familyId: new Types.ObjectId(familyId) })) return true;
    }
    return false;
  }

  /** The owner's profile. The seed command needs one, even if nobody has signed in yet. */
  async ownProfile(familyId: string): Promise<string> {
    const { familyMembers } = this.repositories;
    const profile =
      (await familyMembers.findOwner(familyId)) ??
      (await familyMembers.create(familyId, { firstName: PLACEHOLDER_NAME, relationship: 'self' }));
    return profile.id;
  }

  /** Deletes all records of a family, but not its members. Used only by the seed command. */
  async deleteAllRecords(familyId: string): Promise<void> {
    for (const model of this.recordModels()) {
      await model.deleteMany({ familyId: new Types.ObjectId(familyId) });
    }
  }

  /** Whether there is nothing that a restored backup would replace. */
  async isEmpty(): Promise<boolean> {
    for (const model of this.backedUpModels()) {
      if (await model.exists({})) return false;
    }
    return true;
  }

  /** All records of all families, their members and users, for a backup. */
  readRecords(): Promise<RecordLines> {
    return readRecords(this.connection, this.backedUpModels().map(collectionName));
  }

  /**
   * Saves the given records instead of the current ones, and signs everyone out. Used only by the
   * restore command. A kind of record that the backup does not know, because it is older, stays.
   */
  async replaceRecords(records: RecordLines): Promise<void> {
    const names = this.backedUpModels().map(collectionName);
    const unknown = Object.keys(records).find((name) => !names.includes(name));
    if (unknown) throw new Error(`The backup contains an unknown kind of record: ${unknown}`);

    await this.syncIndexes();
    await replaceRecords(this.connection, {
      ...records,
      [collectionName(this.models.Session)]: [],
    });
  }

  async close(): Promise<void> {
    this.closed = true;
    clearTimeout(this.retryTimer);
    await this.attempt;
    await this.connection.close();
  }

  /** Records that belong to a family. */
  private recordModels(): Model<{ familyId: Types.ObjectId }>[] {
    const { Clinic, DentalVisit, Expense, Attachment, AgentDraft, AgentAuditLog } = this.models;
    return [
      Clinic,
      DentalVisit,
      Expense,
      Attachment,
      AgentDraft,
      AgentAuditLog,
    ] as unknown as Model<{ familyId: Types.ObjectId }>[];
  }

  /** Without sessions: restoring one could sign someone in again who had signed out. */
  private backedUpModels(): AnyModel[] {
    const { User, Family, FamilyMember } = this.models;
    return [...this.recordModels(), User, Family, FamilyMember] as unknown as AnyModel[];
  }

  private allModels(): AnyModel[] {
    return [...this.backedUpModels(), this.models.Session as unknown as AnyModel];
  }

  private async tryConnect(): Promise<void> {
    try {
      await this.open();
      this.options.onConnected?.();
    } catch (error) {
      if (this.closed) return;
      this.options.onConnectionError?.(error);
      this.retryTimer = setTimeout(() => this.connect(), RETRY_DELAY_MS);
    }
  }
}

const collectionName = (model: { collection: { collectionName: string } }): string =>
  model.collection.collectionName;
