import { DomainError, DuplicateRecordError, type User } from '@toothwallet/domain';
import type { UserDto } from '@toothwallet/shared';

import type { FamilyOwner, FamilyService } from '../families/family-service.js';
import type { UnitOfWork } from '../ports.js';
import type { NewUser, Repositories } from '../repositories.js';
import { unauthenticated } from './session-service.js';

/** What Google says about someone, after its signature was checked. */
export type VerifiedPerson = NewUser & FamilyOwner;

/** People who sign in. Not built by `createServices`, so the MCP server cannot reach it. */
export class UserService {
  constructor(
    private readonly repositories: Pick<Repositories, 'users'>,
    private readonly families: FamilyService,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /**
   * Finds the user of a verified identity, or creates one. Only the identity decides who it is. An
   * email address can change hands, so it never gives access to an existing user.
   * Afterwards the user has a family with a profile of their own.
   */
  async signIn(verified: VerifiedPerson): Promise<UserDto> {
    const { users } = this.repositories;
    const existing = await users.findByIdentity(verified.identity);
    const user = existing ? await this.refresh(existing, verified) : await this.create(verified);

    // The same answer as for a wrong token, so that nobody learns about the account.
    if (!user.isActive) throw signInFailed();
    // Nearly always there already. Repairs what an earlier attempt could not finish.
    await this.families.ensure(user.id, verified);
    return toUserDto(user);
  }

  /** For a request with a valid token. The user may have been deactivated since it was signed. */
  async getActive(id: string): Promise<UserDto> {
    const user = await this.repositories.users.findById(id);
    if (!user?.isActive) throw unauthenticated();
    return toUserDto(user);
  }

  private async create(verified: VerifiedPerson): Promise<User> {
    const { users } = this.repositories;
    try {
      return await this.unitOfWork.run(async () => {
        const { identity, email, name, avatarUrl } = verified;
        const user = await users.create({ identity, email, name, avatarUrl });
        await this.families.addMissing(user.id, verified);
        return user;
      });
    } catch (error) {
      if (!(error instanceof DuplicateRecordError)) throw error;
      // Either a simultaneous request created the same user, or another user has this address.
      const winner = await users.findByIdentity(verified.identity);
      if (winner) return winner;
      throw new DomainError('ACCOUNT_CONFLICT', 'This Google account cannot be used here.');
    }
  }

  /** Takes over changes made at Google. */
  private async refresh(user: User, { email, name, avatarUrl }: NewUser): Promise<User> {
    if (user.email === email && user.name === name && user.avatarUrl === avatarUrl) return user;

    const { users } = this.repositories;
    try {
      return (await users.updateProfile(user.id, { email, name, avatarUrl })) ?? user;
    } catch (error) {
      if (!(error instanceof DuplicateRecordError)) throw error;
      // Another user has the new address. Signing in still works, with the old one.
      return (await users.updateProfile(user.id, { name, avatarUrl })) ?? user;
    }
  }
}

export const signInFailed = (): DomainError =>
  new DomainError('GOOGLE_SIGN_IN_FAILED', 'Signing in with Google did not work.');

const toUserDto = ({ id, email, name, avatarUrl }: User): UserDto => ({
  id,
  email,
  name,
  avatarUrl,
});
