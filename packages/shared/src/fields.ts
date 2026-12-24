import { type FieldErrorCode, isCalendarDate, isCurrencyCode, isTooth } from '@toothwallet/domain';
import * as z from 'zod';

/** Options for a refinement whose failure has its own field error code. */
export const fails = (code: FieldErrorCode, message: string) => ({ message, params: { code } });

export const idSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Must be an ID of 24 hexadecimal characters.');

export const calendarDateSchema = z
  .string()
  .refine(isCalendarDate, fails('INVALID_FORMAT', 'Must be a real date, YYYY-MM-DD, from 1900 on.'))
  .meta({ format: 'date', example: '2026-12-21' });

export const currencySchema = z
  .string()
  .refine(isCurrencyCode, fails('INVALID_CURRENCY', 'Must be an ISO 4217 currency code.'))
  .meta({ example: 'EUR' });

/** The number of decimals depends on the currency and is checked together with it. */
export const amountSchema = z
  .string('Must be a string, such as "120.50", so that no precision is lost.')
  .meta({ example: '120.50' });

const NOT_A_TOOTH = fails('INVALID_TOOTH', 'Not a tooth in FDI notation.');

export const toothNumberSchema = z.number().refine(isTooth, NOT_A_TOOTH);

/** For URLs, where every value is text. */
export const toothNumberParameterSchema = z.coerce.number().refine(isTooth, NOT_A_TOOTH);

export const requiredText = (max: number) => z.string().trim().min(1).max(max);

/** Null and empty text both mean "no value". */
export const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const timestampSchema = z.iso.datetime();

export const MAX_PAGE_SIZE = 100;

export const pageQueryFields = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
};

export const dateRangeFields = {
  from: calendarDateSchema.optional().describe('First day included'),
  to: calendarDateSchema.optional().describe('Last day included'),
};

export const isOrderedRange = (range: { from?: string | undefined; to?: string | undefined }) =>
  range.from === undefined || range.to === undefined || range.from <= range.to;

export const ORDERED_RANGE_ERROR = {
  path: ['to'],
  ...fails('INVALID_VALUE', 'Must not be before "from".'),
};

export const booleanParameterSchema = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

export const pageOf = <Item extends z.ZodType>(item: Item) =>
  z.object({
    items: z.array(item),
    page: z.int(),
    pageSize: z.int(),
    totalItems: z.int(),
  });

export interface PageOf<Item> {
  items: Item[];
  page: number;
  pageSize: number;
  totalItems: number;
}

/** One exact total. There is one entry per currency; currencies are never combined. */
export const currencyTotalSchema = z.object({
  currency: z.string(),
  total: z.string(),
  count: z.int(),
});

export type CurrencyTotalDto = z.infer<typeof currencyTotalSchema>;

/** Whom a record is about. Also for archived members, whose records stay. */
export const memberReferenceSchema = z.object({
  id: idSchema,
  firstName: z.string(),
  lastName: z.string().nullable(),
  isArchived: z.boolean(),
});
export type MemberReferenceDto = z.infer<typeof memberReferenceSchema>;

/** For lists. An unknown member gives an empty list. */
export const memberFilterSchema = idSchema
  .optional()
  .describe('Only this family member, who may be archived. Without it, the whole family');

export const REQUIRED_MEMBER_ERROR = {
  path: ['familyMemberId'],
  ...fails('REQUIRED', 'Say which family member this is about.'),
  // Also checked while other fields are missing, so that all of them are named together.
  when: ({ value }: { value: unknown }) => typeof value === 'object' && value !== null,
};

/** One exact total for one member and one currency. */
export const memberTotalSchema = currencyTotalSchema.extend({ member: memberReferenceSchema });
export type MemberTotalDto = z.infer<typeof memberTotalSchema>;

export const clinicReferenceSchema = z.object({ id: idSchema, name: z.string() });

export type ClinicReferenceDto = z.infer<typeof clinicReferenceSchema>;
