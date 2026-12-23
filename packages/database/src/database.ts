import type { DatabaseProbe, Repositories, UnitOfWork } from '@toothwallet/application';
import { type Connection, type Model, Mongoose, Types } from 'mongoose';

import { createModels, type Models } from './models.js';
import { createRepositories } from './repositories/index.js';

const RETRY_DELAY_MS = 3_000;
const SERVER_SELECTION_TIMEOUT_MS = 3_000;
const PING_TIMEOUT_MS = 2_000;

export interface DatabaseOptions {
  uri: string;
  onConnected?: () => void;
  /** Called for every failed attempt. The next attempt follows automatically. */
  onConnectionError?: (error: unknown) => void;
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

  /** Connects once. Rejects if MongoDB cannot be reached. */
  async open(): Promise<void> {
    await this.connection.openUri(this.options.uri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    });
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

  async hasRecords(ownerId: string): Promise<boolean> {
    for (const model of this.allModels()) {
      if (await model.exists({ ownerId: new Types.ObjectId(ownerId) })) return true;
    }
    return false;
  }

  /** Deletes everything an owner has. Used only by the seed command. */
  async deleteAllRecords(ownerId: string): Promise<void> {
    for (const model of this.allModels()) {
      await model.deleteMany({ ownerId: new Types.ObjectId(ownerId) });
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    clearTimeout(this.retryTimer);
    await this.attempt;
    await this.connection.close();
  }

  private allModels(): Model<{ ownerId: Types.ObjectId }>[] {
    return Object.values(this.models) as Model<{ ownerId: Types.ObjectId }>[];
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
