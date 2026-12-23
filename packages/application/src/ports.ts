/** What the application layer needs from the outside world. */

export interface DatabaseProbe {
  /** Resolves to false, rather than rejecting, when the database cannot be reached. */
  isAvailable(): Promise<boolean>;
}

export interface UnitOfWork {
  /**
   * Runs `work` in one transaction: everything is saved, or nothing is.
   * `work` can run more than once if MongoDB asks for a retry, so it must have no other side
   * effects. Its database calls must run one after another, never with Promise.all.
   */
  run<T>(work: () => Promise<T>): Promise<T>;
}

/**
 * Private storage for file contents, addressed by key. The three basic operations match object
 * storage such as S3 or Cloudflare R2, so another provider only needs another implementation.
 * Keys are chosen by FileService and contain only letters, digits, "-" and "/".
 */
export interface FileStorage {
  /** Fails if the key exists: stored files never change. */
  put(key: string, content: Uint8Array, contentType: string): Promise<void>;
  /** Resolves to null if there is no such file. */
  get(key: string): Promise<Uint8Array | null>;
  /** Succeeds if there is no such file. */
  delete(key: string): Promise<void>;
  list(prefix: string): Promise<StoredFile[]>;
}

export interface StoredFile {
  key: string;
  storedAt: Date;
}

export interface Clock {
  now(): Date;
}
