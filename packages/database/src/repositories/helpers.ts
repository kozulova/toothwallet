import type { DateRange, PageRequest } from '@toothwallet/application';
import {
  DomainError,
  DuplicateRecordError,
  type FieldError,
  validationError,
} from '@toothwallet/domain';
import { Error as MongooseError, mongo, trusted, Types } from 'mongoose';

/** MongoDB's code for a violated unique index. */
const DUPLICATE_KEY = 11_000;

const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** For looking up a record: a malformed ID cannot match anything. */
export function parseId(id: string): Types.ObjectId | undefined {
  return typeof id === 'string' && OBJECT_ID.test(id) ? new Types.ObjectId(id) : undefined;
}

/** For families, filters and references: a malformed ID is a mistake. */
export function requireId(id: string): Types.ObjectId {
  const objectId = parseId(id);
  if (!objectId) throw new DomainError('VALIDATION_ERROR', 'An ID is not valid.');
  return objectId;
}

/** Keeps null and undefined, which mean "clear" and "leave unchanged". */
export function toReference<T extends null | undefined>(id: string | T): Types.ObjectId | T {
  return id === null || id === undefined ? id : requireId(id);
}

export function toIdString(id: Types.ObjectId | null | undefined): string | null {
  return id ? id.toHexString() : null;
}

/** For looking up several records: malformed IDs are ignored. */
export function anyOf(ids: readonly string[]) {
  return trusted({ $in: ids.map(parseId).filter((id) => id !== undefined) });
}

/** Removes undefined values: Mongoose would delete those fields instead of leaving them unchanged. */
export function definedOnly<T extends object>(changes: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/**
 * Filters are sanitized: an operator such as $gte only works inside `trusted`. Values go through
 * String() first, so an object from outside can never become an operator.
 */
export function dateRange({ from, to }: DateRange) {
  if (from === undefined && to === undefined) return undefined;
  return trusted({
    ...(from !== undefined && { $gte: String(from) }),
    ...(to !== undefined && { $lte: String(to) }),
  });
}

export function skipped({ page, pageSize }: PageRequest): number {
  return (page - 1) * pageSize;
}

/**
 * Runs a write and turns a Mongoose validation failure into a DomainError. The error names
 * the fields but not their values, which can be personal. This is the last line of defense: input is
 * normally rejected earlier, with a more precise error.
 */
export async function validated<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof MongooseError.ValidationError) {
      throw validationError(
        ...Object.entries(error.errors).map(([path, issue]) =>
          issue instanceof MongooseError.ValidatorError && issue.kind === 'user defined'
            ? invalid(path, issue.message)
            : invalid(path, `is not valid (${issue.kind})`),
        ),
      );
    }
    if (
      error instanceof MongooseError.CastError ||
      error instanceof MongooseError.StrictModeError
    ) {
      throw validationError(invalid(error.path, 'is not valid'));
    }
    throw error;
  }
}

/** Like `validated`, and turns a violated unique index into a DuplicateRecordError. */
export async function refuseDuplicates<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await validated(write);
  } catch (error) {
    if (error instanceof mongo.MongoServerError && error.code === DUPLICATE_KEY) {
      throw new DuplicateRecordError();
    }
    throw error;
  }
}

function invalid(path: string, message: string): FieldError {
  return { path, code: 'INVALID_VALUE', message };
}

/** MongoDB refuses a null character in a pattern, unless it is written as an escape. */
export const escapeRegex = (text: string): string =>
  text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replaceAll('\0', '\\x00');
