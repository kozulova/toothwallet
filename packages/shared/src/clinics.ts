import { MAX_LENGTH, RECORD_SOURCES } from '@toothwallet/domain';
import * as z from 'zod';

import {
  currencyTotalSchema,
  idSchema,
  optionalText,
  pageOf,
  pageQueryFields,
  requiredText,
  timestampSchema,
} from './fields.js';

export const createClinicSchema = z.strictObject({
  name: requiredText(MAX_LENGTH.name),
  address: optionalText(MAX_LENGTH.address),
  phone: optionalText(MAX_LENGTH.phone),
  notes: optionalText(MAX_LENGTH.notes),
});
export type CreateClinicInput = z.output<typeof createClinicSchema>;

export const updateClinicSchema = createClinicSchema.partial();
export type UpdateClinicInput = z.output<typeof updateClinicSchema>;

export const listClinicsQuerySchema = z.strictObject({
  search: z.string().trim().max(MAX_LENGTH.name).optional().describe('Part of the name'),
  ...pageQueryFields,
});
export type ListClinicsQuery = z.output<typeof listClinicsQuerySchema>;

export const clinicSchema = z.object({
  id: idSchema,
  name: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  notes: z.string().nullable(),
  source: z.enum(RECORD_SOURCES),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  visitCount: z.int(),
  expenseCount: z.int().describe('Expenses of the clinic, directly or through a visit'),
  totalsByCurrency: z.array(currencyTotalSchema),
});
export type ClinicDto = z.infer<typeof clinicSchema>;

export const clinicPageSchema = pageOf(clinicSchema);
