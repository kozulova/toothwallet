import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

import * as z from 'zod';

const REPOSITORY_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

const LOOPBACK_HOSTS = ['127.0.0.1', '::1', 'localhost'];

const commaSeparatedList = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string()).min(1, 'must contain at least one value'));

/** Where uploaded files are kept. Relative paths start at the repository root. */
const attachmentsDirectory = z
  .string()
  .min(1, 'must not be empty')
  .prefault('data/attachments')
  .transform((path) => resolve(REPOSITORY_ROOT, path));

/** Variables used by every process that runs the application services. */
export const baseEnvSchema = z.object({
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://')
    .default('mongodb://127.0.0.1:27017/toothwallet?replicaSet=rs0'),
  /** Owner of every record while there is only one user (ADR 0005). */
  LOCAL_OWNER_ID: z
    .string()
    .regex(/^[0-9a-f]{24}$/, 'must be 24 hexadecimal characters')
    .default('000000000000000000000001'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export const apiEnvSchema = baseEnvSchema.extend({
  API_HOST: z
    .string()
    .refine((host) => LOOPBACK_HOSTS.includes(host), {
      message: 'must be a loopback address, because the API has no authentication',
    })
    .default('127.0.0.1'),
  ATTACHMENTS_DIR: attachmentsDirectory,
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  ALLOWED_HOSTS: commaSeparatedList.prefault('localhost:3000,127.0.0.1:3000,localhost:5173'),
  ALLOWED_ORIGINS: commaSeparatedList.prefault(
    'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173',
  ),
});

export const mcpEnvSchema = baseEnvSchema.extend({
  /**
   * Who asks the user before an AI agent's record is saved.
   * "toothwallet": the MCP server itself, through the agent's app. Refused if the app cannot ask.
   * "agent": the agent. The server cannot check that it did.
   */
  MCP_CONFIRMATION: z.enum(['toothwallet', 'agent']).default('toothwallet'),
});

export type BaseEnv = z.infer<typeof baseEnvSchema>;
export type ApiEnv = z.infer<typeof apiEnvSchema>;
export type McpEnv = z.infer<typeof mcpEnvSchema>;
