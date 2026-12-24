import { DuplicateRecordError, notFound, normalizeEmail } from '@toothwallet/domain';
import type { FamilyDto, UpdateFamilyInput } from '@toothwallet/shared';

import type { UnitOfWork } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { toMemberDto } from './family-member-service.js';

/** What the first family is made from. */
export interface FamilyOwner {
  email: string;
  firstName: string;
  lastName: string | null;
}

/** Whoever has this address gets the family that owns the records from before signing in existed. */
export interface LocalOwner {
  email: string;
  familyId: string;
}

/**
 * The family of a user. Not built by `createServices`, because the MCP server has no users.
 *
 * Authorization: `idOf` turns the signed-in user into a family ID. Everything else takes that ID and
 * passes it to the repositories, which put it into every query. No family ID from a client is used.
 */
export class FamilyService {
  constructor(
    private readonly repositories: Pick<Repositories, 'families' | 'familyMembers'>,
    private readonly unitOfWork: UnitOfWork,
    private readonly localOwner?: LocalOwner,
  ) {}

  /** Resolves to null if the family is missing. Signing in again creates it. */
  async idOf(userId: string): Promise<string | null> {
    return (await this.repositories.families.findByOwner(userId))?.id ?? null;
  }

  async get(familyId: string): Promise<FamilyDto> {
    const family = await this.repositories.families.findById(familyId);
    if (!family) throw notFound('family');

    const members = await this.repositories.familyMembers.list(familyId, { archived: false });
    return { id: family.id, name: family.name, members: members.map(toMemberDto) };
  }

  async update(familyId: string, { name }: UpdateFamilyInput): Promise<FamilyDto> {
    const family = await this.repositories.families.rename(familyId, name);
    if (!family) throw notFound('family');
    return this.get(familyId);
  }

  /** Creates the family and the owner's profile, or whatever is missing. Safe to repeat. */
  async ensure(userId: string, owner: FamilyOwner): Promise<void> {
    if (await this.isComplete(userId)) return;

    const create = () => this.unitOfWork.run(() => this.addMissing(userId, owner));
    try {
      await create();
    } catch (error) {
      if (!(error instanceof DuplicateRecordError)) throw error;
      // A simultaneous request was faster. This time its result is found.
      await create();
    }
  }

  /** The same without its own transaction, for a caller that has one. */
  async addMissing(userId: string, owner: FamilyOwner): Promise<void> {
    const { families, familyMembers } = this.repositories;
    const { firstName, lastName } = owner;
    const existing = await families.findByOwner(userId);
    const isNew = existing === null;
    const family =
      existing ??
      (await families.create({
        id: await this.localFamilyId(owner),
        ownerUserId: userId,
        name: lastName ?? firstName,
      }));

    const profile = await familyMembers.findOwner(family.id);
    if (!profile) {
      await familyMembers.create(family.id, {
        firstName,
        lastName,
        relationship: 'self',
        dateOfBirth: null,
      });
    } else if (isNew) {
      // Made for the records from before, when nobody knew the name.
      await familyMembers.update(family.id, profile.id, { firstName, lastName });
    }
  }

  private async isComplete(userId: string): Promise<boolean> {
    const familyId = await this.idOf(userId);
    return (
      familyId !== null && (await this.repositories.familyMembers.findOwner(familyId)) !== null
    );
  }

  /** Only the first time, and only for a verified address. Afterwards the address does not count. */
  private async localFamilyId({ email }: FamilyOwner): Promise<string | undefined> {
    if (!this.localOwner) return undefined;
    const { email: localEmail, familyId } = this.localOwner;
    if (normalizeEmail(email) !== normalizeEmail(localEmail)) return undefined;
    return (await this.repositories.families.findById(familyId)) ? undefined : familyId;
  }
}
