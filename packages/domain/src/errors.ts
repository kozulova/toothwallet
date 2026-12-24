/** Codes for failures that business rules can raise. Documented in docs/API_SPEC.md. */
export const DOMAIN_ERROR_CODES = [
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CLINIC_IN_USE',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_FILE_TYPE',
  'REFERENCE_NOT_FOUND',
  'GOOGLE_SIGN_IN_FAILED',
  'GOOGLE_UNAVAILABLE',
  'ACCOUNT_CONFLICT',
  'UNAUTHENTICATED',
  'REFRESH_CONFLICT',
  'OWNER_NOT_ARCHIVABLE',
  'MEMBER_ARCHIVED',
] as const;

export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

export const FIELD_ERROR_CODES = [
  'REQUIRED',
  'INVALID_FORMAT',
  'INVALID_VALUE',
  'TOO_LONG',
  'INVALID_TOOTH',
  'INVALID_CURRENCY',
  'INVALID_AMOUNT',
  'DATE_IN_FUTURE',
  'NOT_FOUND',
] as const;

export type FieldErrorCode = (typeof FIELD_ERROR_CODES)[number];

/** One invalid field. `path` is like "treatments.0.type". */
export interface FieldError {
  path: string;
  code: FieldErrorCode;
  message: string;
}

/** An expected failure. Entry points translate it to an HTTP or MCP error. */
export class DomainError extends Error {
  override readonly name = 'DomainError';

  constructor(
    readonly code: DomainErrorCode,
    message: string,
    readonly fieldErrors: readonly FieldError[] = [],
  ) {
    super(message);
  }
}

/** Why a prepared record of an AI agent cannot be confirmed or cancelled. */
export const DRAFT_ERROR_CODES = [
  'DRAFT_NOT_FOUND',
  'DRAFT_EXPIRED',
  'DRAFT_CANCELLED',
  'DRAFT_ALREADY_CONFIRMED',
  'DRAFT_INCOMPLETE',
  'DRAFT_TYPE_MISMATCH',
] as const;

export type DraftErrorCode = (typeof DRAFT_ERROR_CODES)[number];

/** Separate from DomainError, because the REST API has no drafts. */
export class DraftError extends Error {
  override readonly name = 'DraftError';

  constructor(
    readonly code: DraftErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export function validationError(...fieldErrors: FieldError[]): DomainError {
  return new DomainError('VALIDATION_ERROR', 'One or more fields are invalid.', fieldErrors);
}

export function notFound(what: string): DomainError {
  return new DomainError('NOT_FOUND', `This ${what} does not exist.`);
}

/**
 * Something that may exist only once exists already, perhaps because of a simultaneous request. For
 * services, which decide what it means. It is not an answer to a client.
 */
export class DuplicateRecordError extends Error {
  override readonly name = 'DuplicateRecordError';

  constructor() {
    super('A record that must be unique exists already.');
  }
}
