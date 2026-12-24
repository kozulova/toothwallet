import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { problemSchema } from '@toothwallet/shared';
import * as z from 'zod';

const PROBLEMS = {
  400: 'Invalid input',
  401: 'Not signed in, or signing in did not work',
  403: 'The Origin is missing or not allowed',
  404: 'The record does not exist',
  409: 'It conflicts with other data, for example a clinic that is in use',
  413: 'The file is too large',
  415: 'The file type is not supported',
  422: 'A linked record does not exist',
  429: 'Too many requests',
  503: 'Another service cannot be reached',
} as const;

interface Documentation {
  summary: string;
  /** Leave out for a response without a body. */
  response?: z.ZodType;
  /** The schemas of `@Body` and `@Query`, which NestJS does not document by itself. */
  body?: z.ZodType;
  query?: z.ZodType;
  /** The text fields sent next to an uploaded `file`. */
  upload?: z.ZodType;
  /** The media types of a response that is a file. */
  files?: readonly string[];
  status?: 200 | 201 | 204;
  problems?: (keyof typeof PROBLEMS)[];
}

/** Documents an endpoint in OpenAPI, using the same schemas as the code. */
export function Documented({
  summary,
  response,
  body,
  query,
  upload,
  files = [],
  status = 200,
  problems = [],
}: Documentation) {
  return applyDecorators(
    ApiOperation({ summary }),
    ...(upload ? [ApiConsumes('multipart/form-data'), ApiBody({ schema: withFile(upload) })] : []),
    ...(query ? queryParameters(query) : []),
    ...(body ? [ApiBody({ schema: toOpenApi(body) as object })] : []),
    ApiResponse({
      status,
      description: response || files.length > 0 ? 'Success' : 'Done',
      ...(response && { standardSchema: response }),
      ...(files.length > 0 && {
        content: Object.fromEntries(files.map((type) => [type, { schema: BINARY }])),
      }),
    }),
    ...problems.map((problem) =>
      ApiResponse({
        status: problem,
        description: PROBLEMS[problem],
        standardSchema: problemSchema,
      }),
    ),
  );
}

const toOpenApi = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input' });

const BINARY = { type: 'string', format: 'binary' } as const;

function withFile(fields: z.ZodType) {
  const { properties = {}, required = [], ...schema } = toOpenApi(fields);
  return {
    ...schema,
    properties: { file: BINARY, ...properties },
    required: ['file', ...required],
  } as NonNullable<Extract<Parameters<typeof ApiBody>[0], { schema?: unknown }>['schema']>;
}

type Parameter = Extract<Parameters<typeof ApiQuery>[0], { schema?: unknown }>['schema'] & {
  description?: string;
};

function queryParameters(query: z.ZodType) {
  const { properties = {}, required = [] } = toOpenApi(query);
  return Object.entries(properties).map(([name, property]) => {
    const { description, ...schema } = property as Parameter;
    return ApiQuery({
      name,
      required: required.includes(name),
      schema,
      ...(description && { description }),
    });
  });
}
