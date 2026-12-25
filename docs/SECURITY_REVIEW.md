# Toothwallet: Security Review

Review of signing in, sessions, access to records, files and the web app, version 0.1.0, on 24 December 2026.

**This is not a certification, and no software is absolutely secure.** The same AI assistant wrote the code and reviewed it. To reduce the bias, attacks were run against the running application instead of only reading the code. Before Toothwallet is reachable by others, a person who did not write it should review it too.

## 1. Result

- No way was found to read or change records of another family, to sign in as someone else, or to use a manipulated token.
- Five weaknesses were confirmed and fixed. None was critical or high.
- **Toothwallet is fit for use on your own computer. It is not ready for the internet.** What is missing is in [section 4](#4-known-limitations).

## 2. Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | Medium | **A deactivated user kept access for up to 15 minutes.** `/auth/me` and refreshing refused them, but clinics could still be read and even added with the old access token | Fixed. Every request checks that the user is active |
| 2 | Low, medium once hosted | **No content security policy.** If foreign code ever got into a page, nothing would have stopped it from running and reading records | Fixed for the finished app. A script added to the page no longer runs. Vite adds its own scripts while developing, so it does not apply there |
| 3 | Low | **Other websites could show Toothwallet inside their own page** and lay something over its buttons. Someone would have been signed out there, because the cookie is not sent, so only the landing page was visible | Fixed. Browsers refuse it |
| 4 | Low | **A prepared link could block the app.** After opening an address such as `http://localhost:5173//example.com/`, signing in ended in an error page, and forms could not be closed. The other website was never opened | Fixed. The address is corrected at the start |
| 5 | Informational | The API documentation at `/api/docs` lacked the protective headers of the API | Fixed |

Findings 1 and 4 have automated tests that did not exist before. Findings 2 and 3 are headers. They were tested in Chromium with and without the fix.

## 3. What was checked

**Attacks on the running API:**

| Attack | Result |
|---|---|
| Another family's clinic, member and export by ID: read, change, delete | 404, like a record that does not exist |
| Sending `familyId`, `ownerId`, `userId` or `source` along | 400 |
| Database operators in the address, such as `memberId[$ne]=x`, and `__proto__` in the body | 400 |
| Access tokens: unsigned (`alg: none`), wrong key, key of the other type, wrong type, audience or issuer, no expiry | 401 |
| Refresh token as access token, token in the address, only the cookie | 401 |
| `google`, `refresh` and `logout` from another website, another port, `null` or without `Origin` | 403 |
| CORS request from another website | No permission given |
| Wrong `Host` (DNS rebinding) | 403 |
| Eight simultaneous refreshes with the same cookie | One succeeds, seven get `REFRESH_CONFLICT`, the session stays |
| Old refresh token a minute later | 401, and the session ends for both sides |
| Signing out and refreshing at the same moment | Signed out |
| Guessing at sign-in, with a different `X-Forwarded-For` each time | 429 after the tenth sign-in attempt in a minute |
| Tokens, email addresses, names and filters in the log, at its most detailed level | None |
| Raw refresh tokens in the database | None, only hashes |

**In the browser:** nothing in `localStorage`, `sessionStorage` or global variables; the refresh cookie cannot be read by scripts; secrets from `.env` are not in the finished files, only the client ID, which is public. The code never puts text into a page as HTML.

**Dependencies:** `pnpm audit` reported no known vulnerabilities on that day.

**Automated tests** use a test double for Google's keys, but Google's real library for checking signature, audience, issuer and expiry.

| Topic | Tests |
|---|---|
| Google token, new and returning users, duplicates, email never links accounts, deactivated users | `apps/api/src/auth/auth.test.ts`, `google-verifier.test.ts` |
| Signing and checking JWTs, expiry, type confusion | `apps/api/src/auth/token-service.test.ts` |
| Rotation, reuse, revocation, sign-out, cookie, Origin, CORS, limits | `apps/api/src/auth/auth.test.ts` |
| Every endpoint refuses a request without a token; families cannot see each other | `apps/api/src/records.test.ts`, `families/families.test.ts` |
| Web app: signing in, restoring after a reload, token in memory only, one repetition, shared refresh, sign-out, protected pages | `apps/web/src/features/auth/auth.test.tsx` |

## 4. Known limitations

**To decide or build before others can reach Toothwallet**, see also [DEPLOYMENT.md](DEPLOYMENT.md#5-what-must-be-built-before-a-deployment):

1. **Any Google account can sign in** and gets its own, separate family. On your own computer, that is intended. The API refuses to listen on a public address.
2. **Only `google` and `refresh` have a limit per minute.** Uploads, exports and everything else have none.
3. The limits count by network address. Behind a hosting platform, all visitors would share one until the API is told to trust that platform's proxy.
4. Nothing is encrypted on the disk by Toothwallet itself: not the database, files or backups. Use FileVault on a Mac.
5. The database has no password. It is reachable from this computer only.

**Accepted:**

6. Signing out does not end access tokens that were already issued. They work for up to 15 minutes. The owner accepted this (ADR 0006).
7. A session continues as long as it is used at least once in 7 days. There is no maximum age, no list of signed-in browsers and no "sign out everywhere".
8. A Google ID token can be used again until it expires, about an hour. Toothwallet neither stores nor logs it, and it travels only to this API.
9. An account cannot be deleted in the app.
10. The AI connection (MCP) has no sign-in. Any program running under your account on this computer can start it and use the family in `LOCAL_OWNER_ID`.

**Not verified:** Google's real button and PDF files in a new tab together with the content security policy; Safari and Firefox.

## 5. Manual test with a real Google account

Automated tests cannot do this. Repeat it after changes to signing in, and before a deployment. Use `pnpm dev`, open <http://localhost:5173> in a private window and keep the developer tools open.

| # | Do | Expected |
|---|---|---|
| 1 | Open `/history` while signed out | The landing page appears |
| 2 | Choose **Continue with Google** and an account | Dental History opens, the page you asked for |
| 3 | Look at the sidebar and at **Family** | Your name, "Account owner", and your own records |
| 4 | Application → Local storage and Session storage | No token. After changing a setting, only `toothwallet.settings` |
| 5 | Application → Cookies | `toothwallet_refresh` with HttpOnly and SameSite Strict |
| 6 | Reload the page | You stay signed in |
| 7 | Open a second tab and reload both at once | Both stay signed in |
| 8 | Sign out, then use the browser's back button | The landing page, no records |
| 9 | Sign in with a **second** Google account | An empty family, nothing from the first |
| 10 | Sign out, stop the API, open the app | "Toothwallet can't reach its server" |
| 11 | Close Google's window without choosing an account | You stay on the landing page and can try again |
| 12 | Repeat 1 to 6 with the finished app: stop `pnpm dev`, run `pnpm build`, `pnpm api:start`, and in a second terminal `pnpm --filter @toothwallet/web preview`. Also open a PDF from **Files** | The same, and no message about "Content Security Policy" in the console |

## 6. Acceptance

| Criterion | Result | Evidence |
|---|---|---|
| A new user can register, an existing one can sign in | Passed | Tests. The owner also uses it with a real Google account since 24 December 2026 |
| Invalid token, wrong client ID and unverified email are rejected | Passed | Tests |
| The user is stored; duplicates are prevented | Passed | Tests, also with simultaneous sign-ins |
| The access token protects the endpoints; an expired one is refreshed | Passed | Tests and attacks |
| The refresh token rotates, and reuse is detected | Passed | Tests and attacks |
| A reload restores the session | Passed | Tests and browser |
| Signing out revokes the session; ended sessions cannot be restored | Passed | Tests and attacks |
| No JWT in `localStorage`, no secrets in the finished files | Passed | Browser, search in the build |
| Automated tests pass | Passed | `pnpm check` |
| Manual checklist in section 5 | **Open** | For the owner |
