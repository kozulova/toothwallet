import { DomainError, type FamilyMember, notFound, validationError } from '@toothwallet/domain';
import type {
  CreateFamilyMemberInput,
  FamilyMemberDto,
  FamilyMemberListDto,
  ListFamilyMembersQuery,
  UpdateFamilyMemberInput,
} from '@toothwallet/shared';

import type { Clock } from '../ports.js';
import type { Repositories } from '../repositories.js';
import { rejectFutureDate } from '../support/rules.js';

/**
 * The people of a family. `familyId` comes from the signed-in user. A member of another family is
 * answered like one that does not exist.
 */
export class FamilyMemberService {
  constructor(
    private readonly repositories: Pick<Repositories, 'familyMembers'>,
    private readonly clock: Clock,
  ) {}

  async list(
    familyId: string,
    { archived = false }: ListFamilyMembersQuery = {},
  ): Promise<FamilyMemberListDto> {
    const members = await this.repositories.familyMembers.list(familyId, { archived });
    return { items: members.map(toMemberDto) };
  }

  /**
   * The one a record is about if nobody was named: the only active member. With several, there is no
   * default, because a record for the wrong person is worse than a question.
   */
  async onlyMember(familyId: string): Promise<FamilyMemberDto | null> {
    const { items } = await this.list(familyId);
    return items.length === 1 ? items[0]! : null;
  }

  async get(familyId: string, id: string): Promise<FamilyMemberDto> {
    return toMemberDto(await this.requireActive(familyId, id));
  }

  async create(familyId: string, input: CreateFamilyMemberInput): Promise<FamilyMemberDto> {
    rejectFutureDate('dateOfBirth', input.dateOfBirth ?? undefined, this.clock);
    return toMemberDto(await this.repositories.familyMembers.create(familyId, input));
  }

  async update(
    familyId: string,
    id: string,
    changes: UpdateFamilyMemberInput,
  ): Promise<FamilyMemberDto> {
    const member = await this.requireActive(familyId, id);
    if (member.relationship === 'self' && changes.relationship !== undefined) {
      throw validationError({
        path: 'relationship',
        code: 'INVALID_VALUE',
        message: "The relationship of the owner's profile cannot change.",
      });
    }
    rejectFutureDate('dateOfBirth', changes.dateOfBirth ?? undefined, this.clock);

    const updated = await this.repositories.familyMembers.update(familyId, id, changes);
    if (!updated) throw notFound('family member');
    return toMemberDto(updated);
  }

  /** Hides a member from lists. All records stay. */
  async archive(familyId: string, id: string): Promise<void> {
    const member = await this.requireActive(familyId, id);
    if (member.relationship === 'self') {
      throw new DomainError('OWNER_NOT_ARCHIVABLE', "The owner's profile cannot be archived.");
    }
    await this.repositories.familyMembers.setArchived(familyId, id, this.clock.now());
  }

  async restore(familyId: string, id: string): Promise<FamilyMemberDto> {
    const member = await this.repositories.familyMembers.setArchived(familyId, id, null);
    if (!member) throw notFound('archived family member');
    return toMemberDto(member);
  }

  private async requireActive(familyId: string, id: string): Promise<FamilyMember> {
    const member = await this.repositories.familyMembers.findById(familyId, id);
    if (!member || member.archivedAt) throw notFound('family member');
    return member;
  }
}

export const toMemberDto = (member: FamilyMember): FamilyMemberDto => ({
  id: member.id,
  firstName: member.firstName,
  lastName: member.lastName,
  relationship: member.relationship,
  dateOfBirth: member.dateOfBirth,
  archivedAt: member.archivedAt?.toISOString() ?? null,
});
