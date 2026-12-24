import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type * as z from 'zod';

/** The .env file in the repository root, found from this file so the working directory is irrelevant. */
const ROOT_ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

export class ConfigError extends Error {
  override readonly name = 'ConfigError';
}

/** Loads the root .env file if there is one. Variables that are already set are kept. */
export function loadRootEnvFile(): void {
  if (existsSync(ROOT_ENV_FILE)) process.loadEnvFile(ROOT_ENV_FILE);
}

/** Validates environment variables. The error names every invalid variable, but no values. */
export function parseEnv<Schema extends z.ZodType>(
  schema: Schema,
  env: Record<string, string | undefined>,
): z.infer<Schema> {
  const result = schema.safeParse(env);
  if (result.success) return result.data;

  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new ConfigError(
    `Invalid Toothwallet configuration:\n${problems.join('\n')}\n` +
      'Set the values in the file .env, then start again. .env.example explains them.',
  );
}
