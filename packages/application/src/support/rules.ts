import { DomainError, isFutureDate, validationError } from '@toothwallet/domain';

import type { Clock } from '../ports.js';

export function rejectFutureDate(path: string, date: string | undefined, clock: Clock): void {
  if (date !== undefined && isFutureDate(date, clock.now())) {
    throw validationError({
      path,
      code: 'DATE_IN_FUTURE',
      message: 'Must not be in the future.',
    });
  }
}

/** Checks that a referenced record exists and belongs to the same owner. */
export async function requireReference(
  path: string,
  id: string | null | undefined,
  repository: { findById(ownerId: string, id: string): Promise<unknown> },
  ownerId: string,
): Promise<void> {
  if (!id || (await repository.findById(ownerId, id))) return;

  throw new DomainError('REFERENCE_NOT_FOUND', 'A linked record does not exist.', [
    { path, code: 'NOT_FOUND', message: 'This record does not exist.' },
  ]);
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
