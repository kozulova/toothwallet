import { ATTACHMENT_KINDS, ATTACHMENT_MIME_TYPES } from '@toothwallet/domain';
import * as z from 'zod';

import {
  booleanParameterSchema,
  idSchema,
  memberFilterSchema,
  memberReferenceSchema,
  pageOf,
  pageQueryFields,
  REQUIRED_MEMBER_ERROR,
  timestampSchema,
} from './fields.js';

export const listAttachmentsQuerySchema = z.strictObject({
  memberId: memberFilterSchema,
  kind: z.enum(ATTACHMENT_KINDS).optional(),
  visitId: idSchema.optional(),
  expenseId: idSchema.optional(),
  linked: booleanParameterSchema
    .optional()
    .describe('Whether the file is linked to a visit or an expense'),
  ...pageQueryFields,
});
export type ListAttachmentsQuery = z.output<typeof listAttachmentsQuerySchema>;

/** The text fields of an upload. The file itself is sent next to them as `file`. */
export const uploadAttachmentSchema = z
  .strictObject({
    familyMemberId: idSchema
      .optional()
      .describe('Required without a link. Otherwise it is the family member of that record'),
    kind: z.enum(ATTACHMENT_KINDS),
    visitId: idSchema.optional(),
    expenseId: idSchema.optional(),
  })
  .refine(
    ({ familyMemberId, visitId, expenseId }) => Boolean(familyMemberId ?? visitId ?? expenseId),
    REQUIRED_MEMBER_ERROR,
  );
export type UploadAttachmentInput = z.output<typeof uploadAttachmentSchema>;

export const attachmentContentQuerySchema = z.strictObject({
  download: booleanParameterSchema
    .default(false)
    .describe('Whether to save the file instead of showing it'),
});
export type AttachmentContentQuery = z.output<typeof attachmentContentQuerySchema>;

export const updateAttachmentSchema = z.strictObject({
  familyMemberId: idSchema.optional().describe('Only for a file without a link'),
  kind: z.enum(ATTACHMENT_KINDS).optional(),
  visitId: idSchema.nullable().optional(),
  expenseId: idSchema.nullable().optional(),
});
export type UpdateAttachmentInput = z.output<typeof updateAttachmentSchema>;

export const attachmentSchema = z.object({
  id: idSchema,
  member: memberReferenceSchema,
  kind: z.enum(ATTACHMENT_KINDS),
  visitId: idSchema.nullable(),
  expenseId: idSchema.nullable(),
  fileName: z.string(),
  mimeType: z.enum(ATTACHMENT_MIME_TYPES),
  size: z.int().describe('Bytes'),
  createdAt: timestampSchema,
});
export type AttachmentDto = z.infer<typeof attachmentSchema>;

export const attachmentPageSchema = pageOf(attachmentSchema);
