import { randomUUID } from 'node:crypto';

import { checkFile, notFound, safeFileName } from '@toothwallet/domain';
import type { AttachmentDto, UploadAttachmentInput } from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Clock, FileStorage } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { RecordViews } from '../support/record-views.js';
import { decideMember, rejectTwoLinks, requireReference } from '../support/rules.js';

export interface UploadedFile {
  fileName: string;
  declaredMimeType: string;
  content: Uint8Array;
}

export interface OpenedFile {
  attachment: AttachmentDto;
  content: Uint8Array;
}

/** A file without a record could still be in the middle of its upload during this time. */
const UPLOAD_GRACE_MS = 60 * 60 * 1000;

/**
 * Stores, opens and deletes files. Separate from AttachmentService because it needs file storage,
 * which only the REST API has: the MCP server cannot reach file contents.
 *
 * The file is written before its record and deleted after it. An interruption can leave an unused
 * file, which `removeUnused` finds, but never a record without a file.
 */
export class FileService {
  private readonly views: RecordViews;

  constructor(
    private readonly repositories: Repositories,
    private readonly storage: FileStorage,
    private readonly clock: Clock = { now: () => new Date() },
  ) {
    this.views = new RecordViews(repositories);
  }

  async upload(
    { familyId }: RequestContext,
    file: UploadedFile,
    { kind, visitId, expenseId, familyMemberId: requested }: UploadAttachmentInput,
  ): Promise<AttachmentDto> {
    const mimeType = checkFile(file);
    rejectTwoLinks({ visitId, expenseId });
    const { visits, expenses, familyMembers } = this.repositories;
    const linkedTo =
      (await requireReference('visitId', visitId, visits, familyId)) ??
      (await requireReference('expenseId', expenseId, expenses, familyId));
    const familyMemberId = await decideMember(familyId, familyMembers, { requested, linkedTo });

    // The user's file name never becomes part of the key.
    const storageKey = `${familyId}/${randomUUID()}`;
    try {
      await this.storage.put(storageKey, file.content, mimeType);
      const attachment = await this.repositories.attachments.create(familyId, {
        familyMemberId,
        kind,
        visitId: visitId ?? null,
        expenseId: expenseId ?? null,
        fileName: safeFileName(file.fileName),
        mimeType,
        size: file.content.length,
        storageKey,
      });
      return await this.views.attachment(familyId, attachment);
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async open({ familyId }: RequestContext, id: string): Promise<OpenedFile> {
    const attachment = await this.repositories.attachments.findById(familyId, id);
    const content = attachment && (await this.storage.get(attachment.storageKey));
    if (!content) throw notFound('file');
    return { attachment: await this.views.attachment(familyId, attachment), content };
  }

  async delete({ familyId }: RequestContext, id: string): Promise<void> {
    const attachment = await this.repositories.attachments.findById(familyId, id);
    if (!attachment || !(await this.repositories.attachments.delete(familyId, id))) {
      throw notFound('file');
    }
    await this.storage.delete(attachment.storageKey);
  }

  /** Finds stored files without a record, and deletes them if asked to. Returns their number. */
  async removeUnused(familyId: string, { confirm }: { confirm: boolean }): Promise<number> {
    const stored = await this.storage.list(`${familyId}/`);
    const used = new Set(await this.repositories.attachments.listStorageKeys(familyId));
    const newest = this.clock.now().getTime() - UPLOAD_GRACE_MS;
    const unused = stored.filter(
      ({ key, storedAt }) => !used.has(key) && storedAt.getTime() < newest,
    );
    if (confirm) for (const { key } of unused) await this.storage.delete(key);
    return unused.length;
  }
}
