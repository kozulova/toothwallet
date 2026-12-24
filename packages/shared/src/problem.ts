import { DOMAIN_ERROR_CODES, FIELD_ERROR_CODES } from '@toothwallet/domain';
import * as z from 'zod';

/** Every error code a client can receive. Documented in docs/API_SPEC.md. */
export const ERROR_CODES = [
  ...DOMAIN_ERROR_CODES,
  'FORBIDDEN_ORIGIN',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** REST error body (RFC 9457, application/problem+json). */
export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.int(),
  code: z.enum(ERROR_CODES),
  detail: z.string(),
  requestId: z.string(),
  errors: z
    .array(z.object({ path: z.string(), code: z.enum(FIELD_ERROR_CODES), message: z.string() }))
    .optional()
    .describe('The invalid fields, if the problem concerns specific fields'),
});

export type Problem = z.infer<typeof problemSchema>;
