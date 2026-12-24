import type { Attachment, FamilyMember } from '@toothwallet/domain';
import { describe, expect, it, vi } from 'vitest';

import type { FileStorage } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { FileService } from './file-service.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const MEMBER = 'a'.repeat(24);
const context = { familyId: 'owner', source: 'web' } as const;
const file = {
  fileName: 'a.pdf',
  declaredMimeType: 'application/pdf',
  content: new TextEncoder().encode('%PDF-1.7'),
};

/** Storage in memory. The integration tests of the API use the real one. */
function setup(attachments: Partial<Repositories['attachments']>) {
  const files = new Map<string, Date>();
  const storage: FileStorage = {
    put: (key) => Promise.resolve(void files.set(key, NOW)),
    get: () => Promise.resolve(null),
    delete: (key) => Promise.resolve(void files.delete(key)),
    list: () => Promise.resolve([...files].map(([key, storedAt]) => ({ key, storedAt }))),
  };
  const member = { id: MEMBER, archivedAt: null } as FamilyMember;
  const familyMembers = {
    findById: () => Promise.resolve(member),
    findByIds: () => Promise.resolve([member]),
  } as Partial<Repositories['familyMembers']> as Repositories['familyMembers'];
  const service = new FileService({ attachments, familyMembers } as Repositories, storage, {
    now: () => NOW,
  });
  return { service, files };
}

describe('FileService', () => {
  it('leaves no file behind when its record cannot be saved', async () => {
    const create = vi.fn().mockRejectedValue(new Error('Database is down'));
    const { service, files } = setup({ create });

    await expect(
      service.upload(context, file, { kind: 'other', familyMemberId: MEMBER }),
    ).rejects.toThrow('Database');
    expect(create).toHaveBeenCalledOnce();
    expect(files.size).toBe(0);
  });

  it('deletes the record before the file, so no record points at nothing', async () => {
    const { service, files } = setup({
      findById: () => Promise.resolve({ storageKey: 'owner/a' } as Attachment),
      delete: () => Promise.reject(new Error('Database is down')),
    });
    files.set('owner/a', NOW);

    await expect(service.delete(context, 'id')).rejects.toThrow('Database');
    expect(files.size).toBe(1);
  });

  it('removes only old files without a record, and only when confirmed', async () => {
    const { service, files } = setup({ listStorageKeys: () => Promise.resolve(['owner/used']) });
    const yesterday = new Date('2026-11-30T12:00:00Z');
    files.set('owner/used', yesterday).set('owner/unused', yesterday).set('owner/uploading', NOW);

    expect(await service.removeUnused('owner', { confirm: false })).toBe(1);
    expect(files.size).toBe(3);
    expect(await service.removeUnused('owner', { confirm: true })).toBe(1);
    expect([...files.keys()]).toEqual(['owner/used', 'owner/uploading']);
  });
});
