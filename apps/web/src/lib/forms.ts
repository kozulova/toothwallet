import type { FieldError } from '@toothwallet/domain';
import { toFieldErrors } from '@toothwallet/shared';
import {
  type FieldErrors,
  type FieldValues,
  type Path,
  type Resolver,
  set,
  type UseFormReturn,
} from 'react-hook-form';
import type { ZodType } from 'zod';

import { ApiError } from './api-client';

interface Options<Values, Output> {
  /** The schema that the API uses. Rules are not repeated in the form. */
  schema: ZodType<Output>;
  /** Turns form values into the request body. */
  toInput: (values: Values) => unknown;
  /** Extra checks that need today's date. */
  check?: (values: Values) => { path: string; type: string }[];
  /** For a request body whose fields are in another place than in the form. */
  toFormPath?: (path: string, values: Values) => string;
}

/** Validates a form with the schema of the API. Errors carry a code that FormField translates. */
export function schemaResolver<Values extends FieldValues, Output>({
  schema,
  toInput,
  check = () => [],
  toFormPath = (path) => path,
}: Options<Values, Output>): Resolver<Values, unknown, Output> {
  return (values) => {
    const input = toInput(values);
    const result = schema.safeParse(input);
    const problems = [
      // First, because these explain more than the general errors of the schema.
      ...check(values),
      ...(result.success ? [] : toFieldErrors(result.error.issues, input)).map((error) => ({
        path: toFormPath(error.path, values),
        type: error.code,
      })),
    ];
    if (result.success && problems.length === 0) return { values: result.data, errors: {} };

    const errors: FieldErrors<Values> = {};
    // The first problem of a field is the one to show.
    for (const { path, type } of problems.reverse()) set(errors, path, { type });
    return { values: {}, errors };
  };
}

/** Shows errors from the API at their fields. Returns false if there were none to show. */
export function showServerErrors<Values extends FieldValues, Output>(
  form: UseFormReturn<Values, unknown, Output>,
  error: unknown,
  toFormPath: (path: string) => string = (path) => path,
): boolean {
  const errors: readonly FieldError[] =
    error instanceof ApiError ? (error.problem?.errors ?? []) : [];
  errors.forEach(({ path, code }, index) => {
    form.setError(toFormPath(path) as Path<Values>, { type: code }, { shouldFocus: index === 0 });
  });
  return errors.length > 0;
}

/** Optional text: an empty field clears the value. */
export const textOrNull = (text: string): string | null => text.trim() || null;
