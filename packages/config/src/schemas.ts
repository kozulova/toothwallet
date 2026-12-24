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

/** For commands that work with records and files, but do not serve requests. */
export const storageEnvSchema = baseEnvSchema.extend({ ATTACHMENTS_DIR: attachmentsDirectory });

const SECONDS_PER_UNIT = { s: 1, m: 60, h: 3_600, d: 86_400 } as const;

/** A time such as "15m" or "7d", as seconds. */
const duration = z
  .string()
  .regex(/^[1-9]\d{0,5}[smhd]$/, 'must be a number with s, m, h or d, such as 15m')
  .transform(
    (text) => Number(text.slice(0, -1)) * SECONDS_PER_UNIT[text.at(-1) as 's' | 'm' | 'h' | 'd'],
  );

const MIN_SECRET_BYTES = 32;
const secret = z
  .string('is required')
  .refine(
    (value) => Buffer.byteLength(value) >= MIN_SECRET_BYTES,
    `must have at least ${MIN_SECRET_BYTES} bytes. Create one with: openssl rand -base64 48`,
  );

export const apiEnvSchema = storageEnvSchema
  .extend({
    API_HOST: z
      .string()
      .refine((host) => LOOPBACK_HOSTS.includes(host), {
        message:
          'must be a loopback address, because Toothwallet is not ready to be reached by others',
      })
      .default('127.0.0.1'),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    ALLOWED_HOSTS: commaSeparatedList.prefault('localhost:3000,127.0.0.1:3000,localhost:5173'),
    ALLOWED_ORIGINS: commaSeparatedList.prefault(
      'http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173',
    ),

    // Signing in with Google (ADR 0006)

    /** Public. Identifies this application at Google. */
    GOOGLE_CLIENT_ID: z
      .string('is required')
      .regex(/^[\w-]+\.apps\.googleusercontent\.com$/, 'must end in .apps.googleusercontent.com'),
    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    JWT_ACCESS_TTL: duration.prefault('15m'),
    JWT_REFRESH_TTL: duration.prefault('7d'),
    /** The Google address whose first sign-in takes over the records that exist already. */
    LOCAL_OWNER_EMAIL: z
      .union([z.literal('').transform(() => undefined), z.email('must be an email address')])
      .optional(),
    /** The safe value is the default, so forgetting it never weakens a cookie. */
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
  })
  .refine((env) => !env.JWT_REFRESH_SECRET || env.JWT_REFRESH_SECRET !== env.JWT_ACCESS_SECRET, {
    path: ['JWT_REFRESH_SECRET'],
    message: 'must differ from JWT_ACCESS_SECRET',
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
export type StorageEnv = z.infer<typeof storageEnvSchema>;
export type McpEnv = z.infer<typeof mcpEnvSchema>;
