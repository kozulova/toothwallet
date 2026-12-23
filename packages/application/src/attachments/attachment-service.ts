import { type Attachment, notFound } from '@toothwallet/domain';
import type {
  AttachmentDto,
  ListAttachmentsQuery,
  PageOf,
  UpdateAttachmentInput,
} from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Repositories } from '../repositories.js';
import { toAttachmentDto } from '../support/record-views.js';
import { rejectTwoLinks, requireReference } from '../support/rules.js';

/** Descriptions of files. FileService handles the files themselves. */
export class AttachmentService {
  constructor(private readonly repositories: Repositories) {}

  async list(
    { ownerId }: RequestContext,
    { page, pageSize, ...filter }: ListAttachmentsQuery,
  ): Promise<PageOf<AttachmentDto>> {
    const { items, totalItems } = await this.repositories.attachments.list(ownerId, filter, {
      page,
      pageSize,
    });
    return { items: items.map(toAttachmentDto), page, pageSize, totalItems };
  }

  async get({ ownerId }: RequestContext, id: string): Promise<AttachmentDto> {
    return toAttachmentDto(await this.find(ownerId, id));
  }

  async update(
    { ownerId }: RequestContext,
    id: string,
    changes: UpdateAttachmentInput,
  ): Promise<AttachmentDto> {
    const { visitId, expenseId } = { ...(await this.find(ownerId, id)), ...changes };
    rejectTwoLinks({ visitId, expenseId });
    await requireReference('visitId', changes.visitId, this.repositories.visits, ownerId);
    await requireReference('expenseId', changes.expenseId, this.repositories.expenses, ownerId);

    const attachment = await this.repositories.attachments.update(ownerId, id, changes);
    if (!attachment) throw notFound('file');
    return toAttachmentDto(attachment);
  }

  private async find(ownerId: string, id: string): Promise<Attachment> {
    const attachment = await this.repositories.attachments.findById(ownerId, id);
    if (!attachment) throw notFound('file');
    return attachment;
  }
}
