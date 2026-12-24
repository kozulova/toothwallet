# Toothwallet: Google sign-in and sessions

**Status:** proposal, waiting for approval. Nothing in the repository was changed. · 23 December 2026

## 1. Decisions I need from you

| # | Question | Recommendation |
|---|---|---|
| **D1** | Your records belong to a fixed local owner. After sign-in you would get a new user ID and **see an empty app**. How do we connect them? | A setting `LOCAL_OWNER_EMAIL`. When that Google address signs in for the first time, its user is created **with the existing owner ID**. No record, file or MCP setting has to change |
| **D2** | The prompts name Jest, `class-validator`, DTO classes and a global `ValidationPipe`. The repository uses Vitest, Zod schemas shared with the web app, and its own validation pipe | **Keep the repository's tools.** Two validation systems would mean writing each rule twice |
| **D3** | Prompt 6 extends an "existing" local Kubernetes setup. **There is none**: only `docker-compose.yml` | Finish prompts 1 to 5 with Docker Compose. Then decide whether you want Kubernetes to learn it. It would be new work: images, a web server and manifests |
| **D4** | After sign-out, a stolen access token works for up to 15 minutes, unless every request checks the session in MongoDB | Accept it. It is the usual cost of JWTs, and `refresh` and `me` do check the user. If you want an immediate stop, one extra query per request does it |
| **D5** | Who may sign in? Any Google account could create its own, empty, Toothwallet | Allow it while the API only listens on this computer. Decide again before hosting |

If you approve without comments, I will use the recommendations.

## 2. What the repository looks like now

| Topic | Finding | Consequence |
|---|---|---|
| Structure | pnpm monorepo: `apps/api`, `apps/web`, `apps/mcp`; `packages/domain`, `shared`, `application`, `database`, `config`. ESLint enforces who may import whom | Sign-in rules go to `application`, storage to `database`, HTTP to `apps/api` |
| Identity today | `apps/api/src/http/request-context.ts` gives every request the owner `LOCAL_OWNER_ID`. Every service and repository already takes an `ownerId` | **The services and record repositories need no change.** This was the purpose of ADR 0005 |
| API | NestJS 12, prefix `/api/v1`, Zod validation, one error format (`application/problem+json`), Host and Origin checks, no CORS headers | Reused. The filter turns unknown 4xx errors into 400, so 401 needs its own code |
| Database | Mongoose 9, strict schemas, transactions, indexes made by a command | Two new collections follow the same pattern |
| Web | React Router 8, TanStack Query, `lib/api-client.ts` as the only client, Vite proxy so browser and API share one origin | One place to add the token. No CORS needed |
| MCP | A local process without a browser. Uses `LOCAL_OWNER_ID` | Unchanged. With D1, it sees the same records as you |
| Infrastructure | Docker Compose for MongoDB, a lint workflow, no Kubernetes, no Dockerfile | See D3 |
| Tests | Vitest everywhere, Supertest, a real temporary MongoDB | Same tools |

**Four problems that the prompts do not mention**

1. **Files would stop working.** Previews, "Open" and "Download" are plain links and images. The browser sends no access token with them. They must be loaded by the API client and shown from memory.
2. **`pnpm files:clean` checks only one owner.** It must go through all users.
3. **A backup must not contain sessions.** Restoring one could bring a signed-out session back.
4. **`pnpm backup` must not ask for sign-in secrets.** Today it reads the same settings as the API.

Signing in needs the internet, because Google is involved. An existing session does not.

## 3. Architecture

```mermaid
flowchart LR
    G["Google Identity Services"]
    subgraph web["apps/web"]
        L["Login page"] --> C["api-client: token in memory"]
    end
    subgraph api["apps/api"]
        A["AuthController"] --> V["GoogleVerifier"]
        A --> T["TokenService"]
        GU["AccessTokenGuard"] --> R["Existing controllers"]
    end
    subgraph app["packages/application"]
        U["UserService"]
        S["SessionService"]
        E["Existing services"]
    end
    DB[("MongoDB")]
    G -- "ID token" --> L
    C -- "ID token or cookie" --> A
    C -- "Bearer token" --> GU
    V -. "public keys" .-> G
    A --> U & S
    R --> E
    U & S & E --> DB
```

| Part | Responsibility |
|---|---|
| `GoogleVerifier` | Checks the ID token with `google-auth-library`. The only code that knows Google. Tests replace it |
| `TokenService` | Signs and checks both JWTs with `@nestjs/jwt` |
| `UserService` | Finds or creates a user by Google identity |
| `SessionService` | Creates, rotates and revokes sessions |
| `AccessTokenGuard` | Global, so **every endpoint is protected unless marked `@Public()`**. Public: `health` and the sign-in endpoints that use Google or the cookie |

The guard fills the existing `RequestContext`, with the user ID as `ownerId`. Controllers keep using `@Context()`, so a separate `CurrentUser` decorator is not needed. There is one NestJS `AuthModule`; services are provided by the existing `ServicesModule`, so `UsersModule` and `SessionsModule` would be empty and are left out.

### Sequence

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant W as Web app
    participant G as Google
    participant A as API
    participant M as MongoDB

    rect rgba(120,160,150,0.12)
    Note over P,M: Sign in
    P->>W: Continue with Google
    W->>G: Open sign-in window
    G-->>W: ID token
    W->>A: POST /auth/google { idToken }
    A->>A: Check Origin and rate limit
    A->>A: Check signature, aud, iss, exp, email_verified, sub
    A->>M: Find user by google + sub, or create
    A->>M: Create session with hash of refresh token
    A-->>W: Access token and user, refresh token as HttpOnly cookie
    end

    rect rgba(120,140,180,0.12)
    Note over P,M: Use, and refresh after 15 minutes
    W->>A: GET /visits with Bearer token
    A-->>W: 401 UNAUTHENTICATED
    W->>A: POST /auth/refresh with cookie, once for all waiting requests
    A->>A: Check Origin, signature, alg, iss, aud, exp, typ
    A->>M: Replace hash only if the old one matches
    alt Current token
        A-->>W: New access token, new cookie
        W->>A: GET /visits again, once
        A-->>W: 200
    else Token used a moment ago by another tab
        A-->>W: 409 REFRESH_CONFLICT
        W->>A: Try once more with the new cookie
    else Older token: possible theft
        A->>M: Revoke session
        A-->>W: 401, cookie cleared
        W->>P: Login page
    end
    end

    rect rgba(180,150,120,0.12)
    Note over P,M: Sign out
    P->>W: Sign out
    W->>A: POST /auth/logout with cookie
    A->>M: Revoke session
    A-->>W: 204, cookie cleared
    W->>W: Forget token, user and all loaded records
    end
```

## 4. API contract

Base path `/api/v1`. Errors use the existing problem format.

| Method and path | Needs | Success | Errors |
|---|---|---|---|
| `POST /auth/google` | Allowed `Origin`; `{ "idToken": "…" }` | 200 session, sets cookie | 400, 401 `GOOGLE_SIGN_IN_FAILED`, 403, 409 `ACCOUNT_CONFLICT`, 429, 503 `GOOGLE_UNAVAILABLE` |
| `POST /auth/refresh` | Allowed `Origin`; cookie | 200 session, replaces cookie | 401 `UNAUTHENTICATED`, 403, 409 `REFRESH_CONFLICT`, 429 |
| `POST /auth/logout` | Allowed `Origin`; cookie if there is one | 204, clears cookie | 403 |
| `GET /auth/me` | Access token | 200 user | 401 |
| All others except `/health` | Access token | As today | 401 in addition |

Session, the same for `google` and `refresh`:

```json
{
  "accessToken": "eyJ…",
  "user": {
    "id": "66f0c0a1b2c3d4e5f6a7b8c9",
    "email": "ann@example.com",
    "name": "Ann",
    "avatarUrl": "https://lh3.googleusercontent.com/…"
  }
}
```

- Because `refresh` returns the user, the web app needs one request at startup instead of two. `GET /auth/me` still exists.
- Every Google failure gives the same `GOOGLE_SIGN_IN_FAILED`. The reason goes only to the log, without the token or the address.
- An unknown field such as `email` next to `idToken` is refused, so profile data from the browser cannot be used even by mistake.
- Limits per address: 10 sign-ins and 30 refreshes a minute.

### Tokens

| | Access | Refresh |
|---|---|---|
| Lifetime | 15 minutes | 7 days from the last refresh |
| Algorithm | HS256 only, own secret | HS256 only, another secret |
| Claims | `sub` user, `sid` session, `jti`, `typ: access`, `iss`, `aud`, `iat`, `exp` | The same, `typ: refresh` |
| Kept in | Memory of the page | Cookie `toothwallet_refresh` |

Cookie: `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, no `Domain`, `Secure` in production. `Strict` works because web app and API share one origin; it is safer than the `Lax` in prompt 3. In development `Secure` is off, because Safari does not accept such cookies on `http://localhost`.

## 5. MongoDB

`users`

| Field | Type | Note |
|---|---|---|
| `_id` | ObjectId | Equals `ownerId` of the user's records |
| `email`, `emailNormalized` | String | Normalized: trimmed, lower case. Dots and `+tags` stay |
| `name` | String or null | From Google, updated at every sign-in |
| `avatarUrl` | String or null | `https` only |
| `identities` | `[{ provider: "google", providerId }]` | `providerId` is Google's `sub`. Exactly one in the MVP |
| `isActive` | Boolean | Default `true` |
| `createdAt`, `updatedAt` | Date | |

Indexes: `{ emailNormalized: 1 }` unique · `{ "identities.provider": 1, "identities.providerId": 1 }` unique

`sessions`

| Field | Type | Note |
|---|---|---|
| `_id` | ObjectId | `sid` in the tokens |
| `userId` | ObjectId | |
| `refreshTokenHash` | String | SHA-256. Enough here, because the token is long and random, unlike a password |
| `previousTokenHash`, `rotatedAt` | String, Date or null | Added to your list. They tell two open tabs apart from theft |
| `expiresAt` | Date | Moves forward with every refresh |
| `revokedAt` | Date or null | |
| `createdAt`, `updatedAt` | Date | |

Indexes: `{ userId: 1 }` · `{ expiresAt: 1 }` with TTL 0

**Simultaneous first sign-in.** Both requests try to insert; the unique index lets one succeed. The other gets a duplicate-key error, looks again by Google identity and uses that user. If the identity is still unknown, another account has this address: `ACCOUNT_CONFLICT`, never linked automatically.

**Rotation** is one `findOneAndUpdate` that requires the session ID, the old hash, no revocation and a future `expiresAt`. If it matches nothing and the token equals `previousTokenHash` from the last 10 seconds, the answer is `REFRESH_CONFLICT`. Any other valid but outdated token revokes the session. Without this short window, two tabs opened at the same moment would sign you out.

## 6. Security requirements

| # | Requirement |
|---|---|
| S1 | Check the ID token on the server: signature, `aud` = our client ID, `iss`, `exp`, `email_verified`, non-empty `sub` |
| S2 | Identify by `sub`, never by email. Google says `sub` is unique and never reused, while an address can change ([Google](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)) |
| S3 | Exception for D1: `LOCAL_OWNER_EMAIL` is compared **once**, only while no user has the local owner ID, and only with a verified address. Afterwards only `sub` counts. Prefer a Gmail or Workspace address, because for others Google does not vouch for who owns the mailbox now |
| S4 | Name the algorithm, issuer and audience at every JWT check, and check `typ`. Different secrets for both types |
| S5 | CSRF: the cookie endpoints **require** an allowed `Origin`. Today a missing one is accepted; these endpoints become stricter. `SameSite=Strict` is the second barrier. CORS is not used as protection |
| S6 | CORS stays closed: no CORS headers, as today |
| S7 | Store only hashes of refresh tokens. Never store or log ID tokens, JWTs or cookies |
| S8 | Protected by default through the global guard. A test goes through **all** routes and expects 401 without a token |
| S9 | The API does not start without its secrets, or with a secret under 32 bytes, or with two equal ones |
| S10 | The web app signs out only after a 401. If the API or database is down, the user stays signed in |
| S11 | At sign-in and sign-out, all loaded records are removed from memory, so the next user never sees them |
| S12 | After sign-in, return only to an address inside the app. It is kept in the router, not in the URL, so there is no open redirect |

**Known limits:** malicious script in the page could use the session while the page is open. A session in another tab ends at its next refresh, not at once. There is no "sign out everywhere" screen.

## 7. Settings

All in the root `.env`. Vite is pointed at the same file and passes on only names that start with `VITE_`.

| Variable | Used by | Default | Secret |
|---|---|---|---|
| `GOOGLE_CLIENT_ID` | API | **Required** | No |
| `VITE_GOOGLE_CLIENT_ID` | Web | **Required**, same value | No |
| `JWT_ACCESS_SECRET` | API | **Required**, 32 bytes or more | **Yes** |
| `JWT_REFRESH_SECRET` | API | **Required**, different | **Yes** |
| `JWT_ACCESS_TTL` | API | `15m` | No |
| `JWT_REFRESH_TTL` | API | `7d` | No |
| `LOCAL_OWNER_EMAIL` | API | Empty | No, but personal |
| `NODE_ENV` | API | `production`; `development` in `.env.example` | No |
| `LOCAL_OWNER_ID` | API, MCP | Unchanged | No |

- `FRONTEND_URL` from prompt 1 is left out: `ALLOWED_ORIGINS` already does this.
- `NODE_ENV` defaults to the safe value, so forgetting it never weakens the cookie.
- No Google client **secret** is needed, because only ID tokens are used.
- **This ends "works without configuration".** `pnpm dev` will need a `.env`, and will say what is missing.

**You need to do this once:** in the Google Cloud console, create an OAuth client of type "Web application" with the JavaScript origins `http://localhost` and `http://localhost:5173`. Google asks for both ([Google](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)).

New packages: `google-auth-library`, `@nestjs/jwt`, `@nestjs/throttler` (API); `@react-oauth/google` (web). The one cookie is read with a few lines of code instead of `cookie-parser`.

## 8. Tasks

Each step follows your prompts, ends with `pnpm check` and waits for your review.

| Step | Prompt | Work | Done when |
|---|---|---|---|
| 1 | 1 | Settings, domain types, schemas, repositories, indexes; backup without sessions; `files:clean` for all users | Index, uniqueness, TTL and settings tests pass. The app still works as today |
| 2 | 2 | `GoogleVerifier`, `UserService`, `POST /auth/google` returning the user; D1 | All cases of prompt 2, including simultaneous first sign-in |
| 3 | 3 | Tokens, sessions, refresh, logout, me; Origin rule; rate limits. The guard exists but is not yet global | Rotation, reuse, two tabs, expiry, inactive user |
| 4 | 4 | Login page, session, protected routes, retry after 401, files loaded with the token, sign-out in Settings. **Then the guard becomes global** | The complete flow works in the browser, and every route answers 401 without a token |
| 5 | 5 | Security review, manual test with a real Google account, documents | Report with findings |
| 6 | 6 | Kubernetes, only if you choose it in D3 | Separate proposal |

The guard is switched on together with the web app, so the application is never broken between steps. For the same reason, rate limits move from prompt 5 to step 3.

I can test everything except the real Google window, which needs your client ID and account. You would do that part with a checklist.

## 9. Existing files to change

| File | Change |
|---|---|
| `packages/domain/src/errors.ts`, `index.ts` | New error codes, exports |
| `packages/shared/src/problem.ts`, `index.ts` | New error codes, exports |
| `packages/application/src/repositories.ts`, `create-services.ts`, `index.ts` | User and session repositories and services |
| `packages/database/src/models.ts`, `documents.ts`, `database.ts`, `repositories/index.ts` | New collections. `database.ts` separates record collections from users and sessions for seed, backup and restore |
| `packages/config/src/schemas.ts`, `config.test.ts` | New settings; a smaller set for commands |
| `apps/api/src/app.module.ts`, `create-app.ts`, `services.module.ts`, `swagger.ts` | Auth module, guard, bearer token in the API documentation |
| `apps/api/src/http/request-context.ts`, `problem.ts`, `api-docs.ts` | Context from the token; statuses 401, 429, 503 |
| `apps/api/src/health/health.controller.ts` | `@Public()` |
| `apps/api/src/cli/run.ts`, `clean-files.ts`, `backup/backup.ts` | Smaller settings, all users, users in the backup, no sessions |
| `apps/api/src/api.test.ts`, `records.test.ts`, `backup/backup.test.ts` | Requests with a token |
| `apps/web/src/lib/api-client.ts` | Token, one shared refresh, one retry; also for uploads |
| `apps/web/src/app/app.tsx`, `routes.tsx` | Restore the session, protected routes |
| `apps/web/src/features/files/api.ts`, `file-list.tsx` | Previews, open and download through the client |
| `apps/web/src/pages/settings-page.tsx`, `i18n/en.json` | Account section with sign-out, texts |
| `apps/web/src/testing/render-app.tsx`, `mock-data.ts` | A signed-in user by default |
| `apps/web/vite.config.ts` | Read the root `.env` |
| `package.json`, `apps/api/package.json`, `apps/web/package.json`, `pnpm-lock.yaml` | Packages; `NODE_ENV` for `pnpm dev` |
| `.env.example`, `README.md`, `CLAUDE.md` | Setup |
| `docs/`: `API_SPEC`, `ARCHITECTURE`, `DATA_MODEL`, `REQUIREMENTS`, `PRODUCT_BRIEF`, `UI_UX_SPEC`, `USER_FLOWS`, `DEPLOYMENT`, `ROADMAP`, `DECISIONS/0005` | "No login" is no longer true. ADR 0005 is marked as partly replaced |

**Not changed:** `apps/mcp`, all record services and record repositories.

## 10. New files

| File | Content |
|---|---|
| `packages/domain/src/users.ts` | `User`, `Session`, email normalization |
| `packages/shared/src/auth.ts` | Schemas for requests, user and session |
| `packages/application/src/auth/user-service.ts`, `session-service.ts`, and tests | Rules for users and sessions |
| `packages/database/src/schemas/user.schema.ts`, `session.schema.ts` | Collections and indexes |
| `packages/database/src/repositories/user.repository.ts`, `session.repository.ts` | Storage |
| `apps/api/src/auth/auth.module.ts`, `auth.controller.ts` | Endpoints |
| `apps/api/src/auth/google-verifier.ts` | Google check |
| `apps/api/src/auth/token-service.ts` | JWTs |
| `apps/api/src/auth/access-token.guard.ts` | Guard and `@Public()` |
| `apps/api/src/auth/refresh-cookie.ts` | Read, set and clear the cookie |
| `apps/api/src/auth/auth.test.ts` | Endpoints with a real MongoDB and a replaced Google check |
| `apps/web/src/lib/session.ts` | Token and user in memory, refresh, `useAuth()` |
| `apps/web/src/features/auth/api.ts`, `require-user.tsx` | Sign-in, sign-out, protected routes |
| `apps/web/src/pages/login-page.tsx` | "Continue with Google" |
| `apps/web/src/features/auth/auth.test.tsx` | Web tests |
| `docs/AUTHENTICATION.md` | Lifecycle, Google setup, manual checklist |
| `docs/DECISIONS/0006-google-sign-in.md` | The decision |

`useAuth()` is backed by a small module, like the existing `lib/settings.ts`, instead of the `AuthProvider` in prompt 4. The API client needs the token outside React, and this way it exists in one place only.
