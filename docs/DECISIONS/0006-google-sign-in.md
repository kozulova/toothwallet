# ADR 0006: Google sign-in with application sessions

**Status:** Accepted · **Date:** 2026-12-23

## Context

Toothwallet needs to know who is using it before it can manage more than one person's records. Passwords would mean storing and resetting them.

## Decision

1. The only way to sign in is Google Identity Services. The API verifies the ID token. Google's `sub` identifies the user, never the email address.
2. After that, Toothwallet uses its own tokens: an access JWT for 15 minutes, kept in the memory of the page, and a refresh JWT for 7 days in an `HttpOnly` cookie.
3. Sessions are stored in MongoDB with a hash of the refresh token. Every refresh replaces the token. Using an old one ends the session, except within 10 seconds, when two tabs refresh at the same time.
4. Every endpoint is protected unless it is marked as public.
5. Endpoints that use the cookie require an allowed `Origin`.
6. The existing tools stay: Vitest instead of Jest, Zod schemas instead of `class-validator`.
7. An access token stays valid for up to 15 minutes after signing out.
8. While the API listens only on this computer, any Google account may sign in. Each gets its own, separate data.
9. No Kubernetes for now (decided on 24 December 2026). Docker Compose stays.
10. `LOCAL_OWNER_EMAIL` connects the existing records to the right account. [ADR 0007](0007-family-management.md) changes how: the **family**, not the user, gets the existing ID.

## Alternatives

- **Email and password.** More to build and to protect, with no benefit here.
- **A session cookie without JWTs.** Simpler, and signing out would work at once. JWTs were chosen as a requirement of this project.
- **Tokens in `localStorage`.** Any script in the page could read them later.

## Consequences

- Signing in needs the internet, a Google client ID and a `.env` file.
- Previews and downloads of files must be loaded by the web app, because links cannot send a token.
- Backups contain users but no sessions.
- The MCP server has no sign-in. It stays on this computer and works for one configured family.
