import { FIELD_ERROR_CODES, type FieldError, type FieldErrorCode } from '@toothwallet/domain';

/** The parts of a Zod issue that are used here. */
interface Issue {
  message: string;
  path?: readonly (PropertyKey | { key: PropertyKey })[] | undefined;
  code?: string;
  origin?: string;
  keys?: string[];
  params?: { code?: unknown };
}

/** Turns the issues of a Zod schema into the field errors documented in docs/API_SPEC.md. */
export function toFieldErrors(issues: readonly unknown[], input: unknown): FieldError[] {
  return (issues as readonly Issue[]).flatMap((issue) => {
    const keys = (issue.path ?? []).map((key) => (typeof key === 'object' ? key.key : key));

    if (issue.code === 'unrecognized_keys') {
      return (issue.keys ?? []).map((key) => ({
        path: [...keys, key].join('.'),
        code: 'INVALID_VALUE' as const,
        message: 'This field is not accepted.',
      }));
    }
    const code = toCode(issue, valueAt(input, keys));
    const message = code === 'REQUIRED' ? 'This field is required.' : issue.message;
    return [{ path: keys.join('.'), code, message }];
  });
}

function toCode(issue: Issue, value: unknown): FieldErrorCode {
  const custom = FIELD_ERROR_CODES.find((code) => code === issue.params?.code);
  if (custom) return custom;
  if (value === undefined) return 'REQUIRED';

  switch (issue.code) {
    case 'too_small':
      return issue.origin === 'string' ? 'REQUIRED' : 'INVALID_VALUE';
    case 'too_big':
      return issue.origin === 'string' ? 'TOO_LONG' : 'INVALID_VALUE';
    case 'invalid_type':
    case 'invalid_format':
      return 'INVALID_FORMAT';
    default:
      return 'INVALID_VALUE';
  }
}

function valueAt(input: unknown, keys: readonly PropertyKey[]): unknown {
  return keys.reduce<unknown>(
    (value, key) =>
      typeof value === 'object' && value !== null
        ? (value as Record<PropertyKey, unknown>)[key]
        : undefined,
    input,
  );
}
