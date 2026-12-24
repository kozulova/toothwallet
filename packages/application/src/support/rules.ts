import { DomainError, type FamilyMember, isFutureDate, validationError } from '@toothwallet/domain';

import type { Clock } from '../ports.js';
import type { FamilyMemberRepository } from '../repositories.js';

export function rejectFutureDate(path: string, date: string | undefined, clock: Clock): void {
  if (date !== undefined && isFutureDate(date, clock.now())) {
    throw validationError({
      path,
      code: 'DATE_IN_FUTURE',
      message: 'Must not be in the future.',
    });
  }
}

/** Finds a referenced record, which must exist and belong to the same family. */
export async function requireReference<T>(
  path: string,
  id: string | null | undefined,
  repository: { findById(familyId: string, id: string): Promise<T | null> },
  familyId: string,
): Promise<T | null> {
  if (!id) return null;
  const record = await repository.findById(familyId, id);
  if (record) return record;

  throw new DomainError('REFERENCE_NOT_FOUND', 'A linked record does not exist.', [
    { path, code: 'NOT_FOUND', message: 'This record does not exist.' },
  ]);
}

/** Whom a record can be about: someone of the same family who is not archived. */
export async function requireActiveMember(
  familyId: string,
  id: string,
  members: FamilyMemberRepository,
): Promise<FamilyMember> {
  const member = await requireReference('familyMemberId', id, members, familyId);
  if (member?.archivedAt === null) return member;

  throw new DomainError('MEMBER_ARCHIVED', 'Records cannot be added for an archived member.', [
    { path: 'familyMemberId', code: 'INVALID_VALUE', message: 'This member is archived.' },
  ]);
}

/**
 * Decides whom a record is about. The only place that does, for visits, expenses and files.
 *
 * A record that is linked to another one always has its member. Otherwise the requested one counts,
 * or the record keeps the one it has. Someone who is archived keeps old records, but gets no
 * others: neither new ones nor those of someone else.
 */
export async function decideMember(
  familyId: string,
  members: FamilyMemberRepository,
  {
    requested,
    linkedTo,
    current,
  }: {
    requested?: string | undefined;
    linkedTo?: { familyMemberId: string } | null;
    current?: string;
  },
): Promise<string> {
  const wanted = requested?.toLowerCase();
  if (linkedTo && wanted !== undefined && wanted !== linkedTo.familyMemberId) {
    throw validationError({
      path: 'familyMemberId',
      code: 'INVALID_VALUE',
      message: 'Must be the family member of the linked record.',
    });
  }
  const id = linkedTo?.familyMemberId ?? wanted ?? current;
  if (id === undefined) {
    throw validationError({
      path: 'familyMemberId',
      code: 'REQUIRED',
      message: 'This field is required.',
    });
  }
  if (id !== current) await requireActiveMember(familyId, id, members);
  return id;
}

export function rejectTwoLinks(links: {
  visitId?: string | null | undefined;
  expenseId?: string | null | undefined;
}): void {
  if (links.visitId && links.expenseId) {
    throw validationError({
      path: 'expenseId',
      code: 'INVALID_VALUE',
      message: 'A file can be linked to a visit or an expense, not both.',
    });
  }
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
