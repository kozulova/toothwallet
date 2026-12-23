import {
  type InputRequiredResult,
  isInputRequiredResult,
  type McpServer,
  type ServerContext,
  type StandardSchemaWithJSON,
  type ToolAnnotations,
} from '@modelcontextprotocol/server';
import { DomainError, DraftError, type FieldError, validationError } from '@toothwallet/domain';
import { toFieldErrors } from '@toothwallet/shared';
import type { Logger } from 'pino';
import * as z from 'zod';

import { ConfirmationError } from './ask-user.js';

interface Tool<Input, Output> {
  name: string;
  title: string;
  description: string;
  input: z.ZodType<Input>;
  /** Only the fields of this schema are returned, which keeps results short. */
  output: z.ZodType<Output>;
  annotations: ToolAnnotations;
  run: (input: Input, context: ServerContext) => Promise<Output | InputRequiredResult>;
}

/** A tool whose service checks the input itself, because it answers which fields are missing. */
type PrepareTool<Output> = Omit<Tool<unknown, Output>, 'run'> & {
  run: (input: unknown) => Promise<Output>;
};

/** Registers tools that all validate, answer, fail and log in the same way. */
export class ToolRegistry {
  constructor(
    private readonly server: McpServer,
    private readonly logger: Logger,
    private readonly isDatabaseAvailable: () => Promise<boolean>,
  ) {}

  add<Input, Output>({ input, run, ...tool }: Tool<Input, Output>): void {
    this.register(tool, publish(input), (given, context) => {
      const parsed = input.safeParse(given);
      if (!parsed.success) throw validationError(...toFieldErrors(parsed.error.issues, given));
      return run(parsed.data, context);
    });
  }

  addPrepare<Output>({ input, run, ...tool }: PrepareTool<Output>): void {
    this.register(
      tool,
      publish(input, (json) => onlyOptional(json) as JsonSchema),
      run,
    );
  }

  private register<Output>(
    { name, title, description, output, annotations }: Omit<Tool<unknown, Output>, 'input' | 'run'>,
    inputSchema: StandardSchemaWithJSON,
    run: (input: unknown, context: ServerContext) => Promise<unknown>,
  ): void {
    this.server.registerTool(
      name,
      {
        title,
        description,
        inputSchema,
        outputSchema: output,
        annotations: { openWorldHint: false, ...annotations },
      },
      async (input, context) => {
        const start = performance.now();
        // Only the tool, the outcome and the time: arguments and results are private (NFR-5).
        const log = (outcome: string) =>
          this.logger.info({ tool: name, outcome, ms: Math.round(performance.now() - start) });
        try {
          const result = await run(withCodes(input), context);
          if (isInputRequiredResult(result)) {
            log('asked_user');
            return result;
          }
          const structuredContent = output.parse(result) as Record<string, unknown>;
          log('ok');
          return { content: toText(structuredContent), structuredContent };
        } catch (error) {
          const failure = await this.toFailure(error);
          log(failure.code);
          return { isError: true, content: toText(failure), structuredContent: failure };
        }
      },
    );
  }

  /** The error format documented in docs/MCP_SPEC.md. */
  private async toFailure(
    error: unknown,
  ): Promise<{ code: string; message: string; errors?: readonly FieldError[] }> {
    if (error instanceof DomainError) {
      const { code, message, fieldErrors } = error;
      return { code, message, ...(fieldErrors.length > 0 && { errors: fieldErrors }) };
    }
    if (error instanceof DraftError || error instanceof ConfirmationError) {
      return { code: error.code, message: error.message };
    }
    if (!(await this.isDatabaseAvailable())) {
      return {
        code: 'INTERNAL_ERROR',
        message: `The Toothwallet database is not running. The user needs to start it. ${UNCERTAIN}`,
      };
    }
    this.logger.error(error);
    return { code: 'INTERNAL_ERROR', message: `Something went wrong. ${UNCERTAIN}` };
  }
}

/** A connection can break after saving, so this must not promise that nothing was saved. */
const UNCERTAIN =
  'Do not tell the user that anything was saved. A confirm tool can be called again with the ' +
  'same draftId: it never saves twice.';

const toText = (content: object) => [{ type: 'text' as const, text: JSON.stringify(content) }];

type JsonSchema = Record<string, unknown>;

/**
 * Publishes the JSON Schema of a tool's input but leaves checking to this file. Otherwise the SDK
 * would refuse wrong input in its own format, without field codes.
 */
function publish(
  schema: z.ZodType,
  change: (json: JsonSchema) => JsonSchema = (json) => json,
): StandardSchemaWithJSON {
  const json = () => change(z.toJSONSchema(schema, { io: 'input' }));
  return {
    '~standard': {
      version: 1,
      vendor: 'toothwallet',
      validate: (value: unknown) => ({ value }),
      jsonSchema: { input: json, output: json },
    },
  };
}

/**
 * Leaving a field out is how an agent says "unknown", so no field is required and null, which is
 * accepted too, is not offered. Some apps cannot handle fields with several types.
 */
function onlyOptional(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(onlyOptional);
  if (typeof value !== 'object' || value === null) return value;

  const { required, anyOf, ...schema } = value as JsonSchema;
  if (Array.isArray(anyOf)) {
    const [branch, ...others] = (anyOf as JsonSchema[]).filter(({ type }) => type !== 'null');
    if (branch && others.length === 0) return onlyOptional({ ...branch, ...schema });
  }
  return Object.fromEntries(
    Object.entries({
      ...schema,
      ...(anyOf !== undefined && { anyOf }),
      // A property could be called "required" too.
      ...(required !== undefined && !Array.isArray(required) && { required }),
    }).map(([key, item]) => [key, onlyOptional(item)]),
  );
}

const CODE_FIELDS = new Set(['type', 'treatmentType', 'category']);

/** Agents often send names as people write them: "Root canal" becomes "root_canal". */
function withCodes(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withCodes);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      CODE_FIELDS.has(key) && typeof item === 'string'
        ? item
            .trim()
            .toLowerCase()
            .replace(/[\s-]+/g, '_')
        : withCodes(item),
    ]),
  );
}
