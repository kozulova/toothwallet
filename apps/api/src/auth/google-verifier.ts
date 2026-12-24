import { Injectable, Logger } from '@nestjs/common';
import { signInFailed, type VerifiedPerson } from '@toothwallet/application';
import { DomainError, MAX_LENGTH } from '@toothwallet/domain';
import type { OAuth2Client, TokenPayload } from 'google-auth-library';

/**
 * Why Google's library refused a token. Its own messages contain the token and the person's
 * details, so they must never be logged.
 */
const REASONS: [pattern: RegExp, reason: string][] = [
  [/^Wrong recipient/, 'it was made for another client ID. Check GOOGLE_CLIENT_ID'],
  [/^Token used too late/, 'it has expired'],
  [/^Token used too early/, "it is not valid yet. Check this computer's clock"],
  [/^Invalid issuer/, 'it does not come from Google'],
  [/^(Invalid token signature|No pem found)/, 'its signature is wrong'],
];

/** The only code that knows Google. Turns an ID token into a person whose identity is certain. */
@Injectable()
export class GoogleVerifier {
  private readonly logger = new Logger(GoogleVerifier.name);

  constructor(
    private readonly client: OAuth2Client,
    private readonly clientId: string,
  ) {}

  async verify(idToken: string): Promise<VerifiedPerson> {
    await this.loadKeys();

    let payload: TokenPayload | undefined;
    try {
      // Checks the signature, issuer, audience and expiry.
      const ticket = await this.client.verifyIdToken({ idToken, audience: this.clientId });
      payload = ticket.getPayload();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      throw this.refuse(
        REASONS.find(([pattern]) => pattern.test(message))?.[1] ?? 'it is malformed',
      );
    }

    if (!payload?.sub) throw this.refuse('it names no Google account');
    if (!payload.email || payload.email_verified !== true) {
      throw this.refuse('its email address is not verified');
    }
    const { email } = payload;
    const name = shortened(payload.name);
    return {
      identity: { provider: 'google', providerId: payload.sub },
      email,
      name,
      // Google does not promise any name. The family needs one to begin with.
      firstName: shortened(payload.given_name) ?? name ?? shortened(email.split('@')[0]) ?? email,
      lastName: shortened(payload.family_name),
      avatarUrl: payload.picture?.startsWith('https://') ? payload.picture : null,
    };
  }

  /** Separately, because "Google cannot be reached" is not the fault of the token. */
  private async loadKeys(): Promise<void> {
    try {
      await this.client.getFederatedSignonCertsAsync();
    } catch {
      this.logger.warn(
        "Google's public keys could not be loaded. Is there an internet connection?",
      );
      throw new DomainError('GOOGLE_UNAVAILABLE', 'Google could not be reached.');
    }
  }

  private refuse(reason: string): DomainError {
    this.logger.warn(`Refused a Google token: ${reason}`);
    return signInFailed();
  }
}

/** A very long name must not stop anyone from signing in. */
const shortened = (name: string | undefined): string | null =>
  [...(name?.trim() ?? '')].slice(0, MAX_LENGTH.name).join('') || null;
