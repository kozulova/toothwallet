/** Google is the only way to sign in. See docs/DECISIONS/0006-google-sign-in.md. */
export const IDENTITY_PROVIDERS = ['google'] as const;
export type IdentityProvider = (typeof IDENTITY_PROVIDERS)[number];

/** Who a user is at the provider. `providerId` never changes, unlike an email address. */
export interface Identity {
  provider: IdentityProvider;
  /** Google's `sub`. */
  providerId: string;
}

/** Someone who can sign in. Family members are not users. */
export interface User {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  identities: Identity[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** One signed-in browser. A user can have several. */
export interface Session {
  id: string;
  userId: string;
  refreshTokenHash: string;
  /** The hash before the last refresh. Tells two open tabs apart from a stolen token. */
  previousTokenHash: string | null;
  rotatedAt: Date | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const MAX_EMAIL_LENGTH = 254;

/**
 * For finding the same address written differently. Dots and "+tags" stay, because only some
 * providers ignore them.
 */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();
