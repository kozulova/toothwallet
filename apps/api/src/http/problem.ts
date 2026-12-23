import type { FieldError } from '@toothwallet/domain';
import type { ErrorCode, Problem } from '@toothwallet/shared';
import type { Response } from 'express';

const PROBLEMS: Record<ErrorCode, { status: number; title: string }> = {
  VALIDATION_ERROR: { status: 400, title: 'Validation failed' },
  FORBIDDEN_ORIGIN: { status: 403, title: 'Forbidden' },
  NOT_FOUND: { status: 404, title: 'Not found' },
  CLINIC_IN_USE: { status: 409, title: 'Clinic in use' },
  FILE_TOO_LARGE: { status: 413, title: 'File too large' },
  UNSUPPORTED_FILE_TYPE: { status: 415, title: 'File type not supported' },
  REFERENCE_NOT_FOUND: { status: 422, title: 'Linked record not found' },
  INTERNAL_ERROR: { status: 500, title: 'Internal error' },
};

/** Sends an error in the format documented in docs/API_SPEC.md. */
export function sendProblem(
  response: Response,
  code: ErrorCode,
  detail: string,
  errors: readonly FieldError[] = [],
): void {
  const { status, title } = PROBLEMS[code];
  const problem: Problem = {
    type: 'about:blank',
    title,
    status,
    code,
    detail,
    requestId: response.getHeader('X-Request-Id') as string,
    ...(errors.length > 0 && { errors: [...errors] }),
  };
  response.status(status).type('application/problem+json').send(JSON.stringify(problem));
}
