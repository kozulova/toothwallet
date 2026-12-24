import { MAX_LENGTH, RELATIONSHIPS } from '@toothwallet/domain';
import * as z from 'zod';

import {
  booleanParameterSchema,
  calendarDateSchema,
  idSchema,
  optionalText,
  requiredText,
  timestampSchema,
} from './fields.js';

export const updateFamilySchema = z.strictObject({ name: requiredText(MAX_LENGTH.name) });
export type UpdateFamilyInput = z.output<typeof updateFamilySchema>;

export const createFamilyMemberSchema = z.strictObject({
  firstName: requiredText(MAX_LENGTH.name),
  lastName: optionalText(MAX_LENGTH.name),
  relationship: z
    .enum(RELATIONSHIPS)
    .exclude(['self'])
    .describe("The owner's own profile exists already"),
  dateOfBirth: calendarDateSchema.nullable().optional(),
});
export type CreateFamilyMemberInput = z.output<typeof createFamilyMemberSchema>;

export const updateFamilyMemberSchema = createFamilyMemberSchema.partial();
export type UpdateFamilyMemberInput = z.output<typeof updateFamilyMemberSchema>;

export const listFamilyMembersQuerySchema = z.strictObject({
  archived: booleanParameterSchema
    .optional()
    .describe('true lists the archived members instead of the active ones'),
});
export type ListFamilyMembersQuery = z.output<typeof listFamilyMembersQuerySchema>;

export const familyMemberSchema = z.object({
  id: idSchema,
  firstName: z.string(),
  lastName: z.string().nullable(),
  relationship: z.enum(RELATIONSHIPS),
  dateOfBirth: z.string().nullable(),
  archivedAt: timestampSchema.nullable(),
});
export type FamilyMemberDto = z.infer<typeof familyMemberSchema>;

export const familyMemberListSchema = z.object({ items: z.array(familyMemberSchema) });
export type FamilyMemberListDto = z.infer<typeof familyMemberListSchema>;

export const familySchema = z.object({
  id: idSchema,
  name: z.string(),
  members: z.array(familyMemberSchema).describe('Active members, the owner first'),
});
export type FamilyDto = z.infer<typeof familySchema>;
