import { randomUUID } from 'node:crypto';

import { checkFile, notFound, safeFileName } from '@toothwallet/domain';
import type { AttachmentDto, UploadAttachmentInput } from '@toothwallet/shared';

import type { RequestContext } from '../context.js';
import type { Clock, FileStorage } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { toAttachmentDto } from '../support/record-views.js';
import { rejectTwoLinks, requireReference } from '../support/rules.js';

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
  constructor(
    private readonly repositories: Repositories,
    private readonly storage: FileStorage,
    private readonly clock: Clock = { now: () => new Date() },
  ) {}

  async upload(
    { ownerId }: RequestContext,
    file: UploadedFile,
    { kind, visitId, expenseId }: UploadAttachmentInput,
  ): Promise<AttachmentDto> {
    const mimeType = checkFile(file);
    rejectTwoLinks({ visitId, expenseId });
    await requireReference('visitId', visitId, this.repositories.visits, ownerId);
    await requireReference('expenseId', expenseId, this.repositories.expenses, ownerId);

    // The user's file name never becomes part of the key.
    const storageKey = `${ownerId}/${randomUUID()}`;
    try {
      await this.storage.put(storageKey, file.content, mimeType);
      const attachment = await this.repositories.attachments.create(ownerId, {
        kind,
        visitId: visitId ?? null,
        expenseId: expenseId ?? null,
        fileName: safeFileName(file.fileName),
        mimeType,
        size: file.content.length,
        storageKey,
      });
      return toAttachmentDto(attachment);
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async open({ ownerId }: RequestContext, id: string): Promise<OpenedFile> {
    const attachment = await this.repositories.attachments.findById(ownerId, id);
    const content = attachment && (await this.storage.get(attachment.storageKey));
    if (!content) throw notFound('file');
    return { attachment: toAttachmentDto(attachment), content };
  }

  async delete({ ownerId }: RequestContext, id: string): Promise<void> {
    const attachment = await this.repositories.attachments.findById(ownerId, id);
    if (!attachment || !(await this.repositories.attachments.delete(ownerId, id))) {
      throw notFound('file');
    }
    await this.storage.delete(attachment.storageKey);
  }

  /** Finds stored files without a record, and deletes them if asked to. Returns their number. */
  async removeUnused(ownerId: string, { confirm }: { confirm: boolean }): Promise<number> {
    const stored = await this.storage.list(`${ownerId}/`);
    const used = new Set(await this.repositories.attachments.listStorageKeys(ownerId));
    const newest = this.clock.now().getTime() - UPLOAD_GRACE_MS;
    const unused = stored.filter(
      ({ key, storedAt }) => !used.has(key) && storedAt.getTime() < newest,
    );
    if (confirm) for (const { key } of unused) await this.storage.delete(key);
    return unused.length;
  }
}
