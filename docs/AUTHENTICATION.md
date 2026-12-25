# Toothwallet: Signing in

How a sign-in begins, continues and ends. The decision is in [ADR 0006](DECISIONS/0006-google-sign-in.md), the endpoints are in [API_SPEC.md](API_SPEC.md#signing-in).

Every endpoint needs an access token, except `/health`, `/auth/google`, `/auth/refresh` and `/auth/logout`. They are marked with `@Public()`; a new endpoint is protected unless someone marks it. A test calls all documented endpoints without a token.

## The two tokens

| | Access token | Refresh token |
|---|---|---|
| Purpose | Shows with every request who it is | Gets a new access token |
| Valid for | 15 minutes | 7 days since the last refresh |
| In the browser | Memory of the page. Gone after a reload | Cookie that scripts cannot read |
| On the server | Not stored | Only as a SHA-256 hash, in `sessions` |
| Usable | Any number of times | Once |

Why two? The access token is checked without the database, so it cannot be taken back, and therefore lives only briefly. The refresh token lives long, so it is checked against the database and can be ended at any time.

Both are JWTs with the claims `sub` (user), `sid` (session), `jti` (random), `typ`, `iss`, `aud`, `iat` and `exp`. Each kind has its own secret. The algorithm is fixed to HS256, and `typ` is checked too.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active: Sign in with Google
    Active --> Active: Refresh, new token and 7 more days
    Active --> Revoked: Sign out
    Active --> Revoked: Old refresh token used again
    Active --> Expired: 7 days without use
    Revoked --> [*]: Deleted by MongoDB at expiresAt
    Expired --> [*]: Deleted by MongoDB at expiresAt
```

1. **Sign in.** The server checks Google's ID token, finds or creates the user and their [family](ARCHITECTURE.md#14-family-management), and starts a session. If the browser had another session, that one ends.
2. **Refresh.** The server replaces the hash in one atomic step that succeeds only if the old hash is still there. The old token is then used up.
3. **Every other request.** The server checks the access token without the database, and then that the user is still active.
4. **Sign out.** The session is revoked and the cookie removed. An access token that someone copied before still works for up to 15 minutes.

Restoring a backup ends all sessions.

## When an old refresh token comes back

| Situation | Meaning | Answer |
|---|---|---|
| The token was replaced less than 10 seconds ago | Two tabs refreshed at the same moment | `REFRESH_CONFLICT`. The session stays, and the tab tries once more with the new cookie |
| It was replaced earlier | Someone has a copy | The session ends, for the thief and the user. The API log says so |

The 10 seconds have a price: a thief who uses a stolen token within them is not noticed at that moment. They get nothing for it, though, because the answer contains no tokens.

## Protection against other websites (CSRF)

Browsers add cookies by themselves, so another website could try to trigger a refresh or sign-out. Two independent barriers prevent it:

- The cookie is `SameSite=Strict` and limited to `/api/v1/auth`.
- `google`, `refresh` and `logout` require an `Origin` from `ALLOWED_ORIGINS`. A missing one is refused.

The API sends no CORS headers, so other websites cannot read its answers. That is a third layer, not the protection itself. All other endpoints use the access token, which browsers never add by themselves.

## In the web app

| Part | Where |
|---|---|
| Who is signed in, the access token, refresh, sign-out | `lib/session.ts` |
| Adds the token, refreshes and repeats | `lib/api-client.ts` |
| Protects the pages | `features/auth/require-user.tsx` |

```mermaid
sequenceDiagram
    participant P as Page
    participant C as API client
    participant S as Session
    participant A as API
    P->>C: Load visits and expenses
    C->>A: Both, with the expired token
    A-->>C: 401, 401
    C->>S: Refresh, asked twice
    S->>A: One POST /auth/refresh
    A-->>S: New token
    C->>A: Both once more
    A-->>P: Visits and expenses
```

- **Start:** the app asks `/auth/refresh` before it shows a page. The cookie decides whether someone is signed in.
- **One repetition:** a request is repeated once. If the new token is refused too, the user is signed out.
- **One refresh at a time:** requests that fail together wait for the same refresh, because a refresh token works only once.
- **A reload does not lose the new cookie.** The refresh is sent with `keepalive`, so the browser finishes it. Otherwise it would keep the old token, which looks like a stolen one.
- **Only a clear "no" signs out.** If the server cannot be reached, the session is kept, and the app tries again.
- **Nothing remains:** loaded records are dropped from memory when signing out, or when another person signs in.
- **Files** are loaded with the token and then shown from memory. A plain link could not send it.
- Google's script is loaded on the landing page only. Its three buttons share one sign-in (`features/auth/google-sign-in.tsx`), so only one request runs at a time. The client ID comes from `GOOGLE_CLIENT_ID`; Vite passes on that one value.

## Cookie

`toothwallet_refresh`: `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, no `Domain`, and `Secure` unless `NODE_ENV` is `development` or `test`. Safari refuses secure cookies on `http://localhost`, so `.env` needs `NODE_ENV=development` on your own computer.

## Known limits

- Signing out does not end access tokens that were already issued.
- There is no list of signed-in browsers and no "sign out everywhere". Changing `JWT_REFRESH_SECRET` signs everyone out at their next refresh.
- The limits per minute are kept in memory, so they start again with the API.
- There is no maximum age of a session that is used regularly.

The security review with all findings, limits and a manual test for real Google accounts: [SECURITY_REVIEW.md](SECURITY_REVIEW.md).
