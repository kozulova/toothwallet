import { validationError } from '@toothwallet/domain';
import { toFieldErrors } from '@toothwallet/shared';

/** The part of a Zod schema that is used here. */
interface Schema<T> {
  safeParse(
    input: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: readonly unknown[] } };
}

/** A value in which anything can still be missing. */
export type Incomplete<T> = T extends readonly (infer Item)[]
  ? Incomplete<Item>[]
  : T extends object
    ? { [Key in keyof T]?: Incomplete<T[Key]> | undefined }
    : T;

/**
 * Checks what an agent sent. Values that are wrong are refused. Required values that are only
 * missing are listed, so the agent can ask the user for them instead of inventing them.
 */
export function readInput<T>(
  schema: Schema<T>,
  input: unknown,
): { value: Incomplete<T>; missingFields: string[] } {
  const given = withoutEmptyValues(input);
  const result = schema.safeParse(given);
  if (result.success) return { value: result.data as Incomplete<T>, missingFields: [] };

  const errors = toFieldErrors(result.error.issues, given);
  const wrong = errors.filter(({ code }) => code !== 'REQUIRED');
  if (wrong.length > 0) throw validationError(...wrong);
  return { value: given as Incomplete<T>, missingFields: errors.map(({ path }) => path) };
}

/** Agents send null or "" for what they do not know. */
function withoutEmptyValues(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutEmptyValues);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== null && !(typeof item === 'string' && item.trim() === ''))
      .map(([key, item]) => [key, withoutEmptyValues(item)]),
  );
}
