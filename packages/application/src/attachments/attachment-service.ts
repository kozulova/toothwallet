import { type Attachment, notFound } from '@toothwallet/domain';
import type {
  AttachmentDto,
  ListAttachmentsQuery,
  PageOf,
  UpdateAttachmentInput,
} from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Repositories } from '../repositories.js';
import type { RecordViews } from '../support/record-views.js';
import { decideMember, rejectTwoLinks, requireReference } from '../support/rules.js';

/** Descriptions of files. FileService handles the files themselves. */
export class AttachmentService {
  constructor(
    private readonly repositories: Repositories,
    private readonly views: RecordViews,
  ) {}

  async list(
    { familyId }: RequestContext,
    { page, pageSize, ...filter }: ListAttachmentsQuery,
  ): Promise<PageOf<AttachmentDto>> {
    const { items, totalItems } = await this.repositories.attachments.list(familyId, filter, {
      page,
      pageSize,
    });
    return { items: await this.views.attachments(familyId, items), page, pageSize, totalItems };
  }

  async get({ familyId }: RequestContext, id: string): Promise<AttachmentDto> {
    return this.views.attachment(familyId, await this.find(familyId, id));
  }

  async update(
    { familyId }: RequestContext,
    id: string,
    changes: UpdateAttachmentInput,
  ): Promise<AttachmentDto> {
    const { visits, expenses, familyMembers, attachments } = this.repositories;
    const current = await this.find(familyId, id);
    const { visitId, expenseId } = { ...current, ...changes };
    rejectTwoLinks({ visitId, expenseId });
    const linkedTo =
      (await requireReference('visitId', visitId, visits, familyId)) ??
      (await requireReference('expenseId', expenseId, expenses, familyId));
    const familyMemberId = await decideMember(familyId, familyMembers, {
      requested: changes.familyMemberId,
      linkedTo,
      current: current.familyMemberId,
    });

    const attachment = await attachments.update(familyId, id, { ...changes, familyMemberId });
    if (!attachment) throw notFound('file');
    return this.views.attachment(familyId, attachment);
  }

  private async find(familyId: string, id: string): Promise<Attachment> {
    const attachment = await this.repositories.attachments.findById(familyId, id);
    if (!attachment) throw notFound('file');
    return attachment;
  }
}
