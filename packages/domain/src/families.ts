/** `self` is the owner's own profile. Only Toothwallet creates it, once for each family. */
export const RELATIONSHIPS = ['self', 'spouse', 'child', 'other'] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

/** The boundary of all data. Exactly one user owns it. */
export interface Family {
  id: string;
  ownerUserId: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Someone whose dental records are kept. A profile, not a user: it cannot sign in. */
export interface FamilyMember {
  id: string;
  familyId: string;
  firstName: string;
  lastName: string | null;
  relationship: Relationship;
  dateOfBirth: string | null;
  /** Null while the member is active. Members are never deleted. */
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
