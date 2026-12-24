# Toothwallet — Google Authentication Implementation Prompts

## Prompt 0 — Repository analysis and implementation specification

```text
You are a Senior Software Architect working on Toothwallet.

We need to implement Google authentication with JWT-based application sessions.

Technology:
- Frontend: React + TypeScript + Vite
- Backend: NestJS + TypeScript
- Database: MongoDB
- ODM: Mongoose
- Authentication provider: Google Identity Services
- JWT: access and refresh tokens
- Testing: Vitest

First, inspect the existing repository. Do not modify files yet.

Tasks:

1. Identify the frontend and backend structure.
2. Inspect existing dependencies and coding conventions.
3. Identify existing API clients, routing, configuration and error handling.
4. Check existing MongoDB/Mongoose integration.
5. Identify existing infrastructure and local configuration.
6. Identify reusable components and existing architectural decisions.

Produce:

- Authentication architecture proposal.
- Authentication sequence diagram using Mermaid.
- API contract.
- MongoDB schema proposal.
- Security requirements.
- Environment variables specification.
- Implementation task breakdown.
- List of existing files that need modification.
- List of new files that need creation.

Architecture requirements:

- Google ID token is verified by NestJS.
- Google subject (sub) is the external identity identifier.
- User records are persisted in MongoDB.
- Application access JWT expires after 15 minutes.
- Refresh JWT expires after 7 days.
- Access token is stored in frontend memory.
- Refresh token is stored in an HttpOnly cookie.
- Refresh sessions are persisted in MongoDB.
- Refresh tokens are rotated and revoked on logout.
- No passwords or email/password authentication.
- No social account linking in MVP.

Security requirements:
- Validate Google token audience, issuer, expiration and email verification.
- Never trust identity information supplied separately by the frontend.
- Validate JWT algorithm and token type.
- Protect cookie-authenticated endpoints against CSRF.
- Restrict CORS.
- Never expose secrets to frontend code.
- Do not store raw refresh tokens.

Important:
- Do not introduce unnecessary abstractions.
- Do not create microservices.
- Preserve existing repository conventions.
- Avoid unrelated refactoring.

Wait for approval before implementation.
```

## Prompt 1 — Backend authentication foundation

```text
Implement the backend authentication foundation for Toothwallet.

Use the existing NestJS architecture.

Technology:
- NestJS
- TypeScript
- MongoDB
- Mongoose
- class-validator
- class-transformer

Create or extend these modules:

1. AuthModule
2. UsersModule
3. SessionsModule

Implement:

USER SCHEMA

Fields:
- email
- normalized email
- name
- avatar
- identities[]
  - provider
  - providerId
- isActive
- timestamps

Requirements:
- Unique normalized email index.
- Unique compound index for identity provider + providerId.
- Google is the only supported identity provider.
- Do not store Google access or ID tokens.

SESSION SCHEMA

Fields:
- userId
- refreshTokenHash
- expiresAt
- revokedAt
- createdAt
- updatedAt

Requirements:
- Reference User.
- Index userId.
- TTL index on expiresAt.
- Never store raw refresh tokens.
- Support revocation.
- Support multiple active sessions per user.

AUTH CONFIGURATION

Create typed configuration for:
- GOOGLE_CLIENT_ID
- JWT_ACCESS_SECRET
- JWT_REFRESH_SECRET
- JWT_ACCESS_TTL
- JWT_REFRESH_TTL
- FRONTEND_URL
- NODE_ENV

Validate required environment variables on application startup.

Add:
- Global ValidationPipe.
- Whitelisted DTO validation.
- Consistent error handling.
- API prefix /api/v1.
- Proper module boundaries.

Do not implement Google login yet.

Testing:
- Schema validation tests.
- Index verification where practical.
- Configuration validation tests.
- Module initialization tests.

Update documentation with environment variable examples.

Do not commit secrets or real credentials.
```

## Prompt 2 — Google authentication

```text
Implement Google authentication for Toothwallet.

Use google-auth-library.

Install the required dependency if missing.

Create:

POST /api/v1/auth/google

Request DTO:
{
  "idToken": "string"
}

Implementation:

1. Receive the Google ID token.
2. Verify it using Google's OAuth2Client.
3. Use GOOGLE_CLIENT_ID as the expected audience.
4. Validate:
   - Signature
   - Audience
   - Issuer
   - Expiration
   - Email verification
5. Extract:
   - sub
   - email
   - name
   - picture
6. Use sub as the stable Google identity identifier.
7. Find an existing user by Google identity.
8. If no identity exists:
   - Check for an existing user with the same normalized email.
   - Do not automatically link identities.
   - If an existing account has no verified linking flow, return a generic account conflict.
   - Otherwise create a new user.
9. Handle MongoDB duplicate-key errors.
10. Handle concurrent first-login requests safely.

IMPORTANT:
- Never trust profile data sent by React.
- Never identify a Google account by email alone.
- Never store the Google ID token.
- Do not expose Google verification errors to the client.
- Do not log ID tokens or sensitive information.

Return a normalized application user object.

Add unit and integration tests for:
- Valid Google token.
- Invalid signature.
- Wrong audience.
- Expired token.
- Unverified email.
- Missing subject.
- Existing user.
- New user.
- Duplicate identity.
- Concurrent first login.
- MongoDB failure.

Keep the implementation modular and testable.
```

## Prompt 3 — JWT and session management

```text
Implement production-minded JWT authentication and session management.

Use NestJS JWT functionality or an equivalent existing project solution.

TOKEN STRATEGY

Access token:
- JWT
- 15-minute expiration
- Signed with a dedicated access-token secret.
- Stored in React memory.

Refresh token:
- JWT
- 7-day expiration.
- Signed with a separate refresh-token secret.
- Delivered through HttpOnly cookie.
- Never returned in JSON.
- Never stored in browser localStorage or sessionStorage.

JWT CLAIMS

Access token:
- sub: user ID
- sid: session ID
- jti: unique token ID
- typ: access

Refresh token:
- sub: user ID
- sid: session ID
- jti: unique token ID
- typ: refresh

Implement:

1. TokenService
2. AccessTokenGuard
3. CurrentUser decorator
4. Session creation
5. Refresh token rotation
6. Refresh token hash verification
7. Session revocation
8. Logout
9. Token expiration handling

API:

POST /api/v1/auth/refresh
POST /api/v1/auth/logout
GET /api/v1/auth/me

REFRESH FLOW

1. Read refresh cookie.
2. Validate JWT signature, issuer, audience, expiration and typ.
3. Find active session by sid.
4. Verify the refresh token hash.
5. Rotate refresh token.
6. Update stored refresh token hash.
7. Return new access token.
8. Set new refresh cookie.

Security:
- Detect refresh-token reuse.
- Revoke the affected session on reuse.
- Use atomic session updates to prevent concurrent refresh races.
- Never accept access JWTs as refresh JWTs.
- Never accept refresh JWTs as access JWTs.
- Verify that the user is active.
- Use constant-time hash comparison where applicable.
- Revoke sessions on logout.
- Clear cookies with matching cookie attributes.
- Do not reveal whether a particular user exists.

COOKIE CONFIGURATION

Development:
- HttpOnly
- SameSite appropriate for local frontend/backend origins
- Secure=false only for local HTTP development

Production:
- HttpOnly
- Secure=true
- SameSite=Lax when same-site deployment allows it
- Appropriate cookie domain and path

CSRF:
- Validate Origin on cookie-authenticated endpoints.
- Implement an appropriate CSRF protection mechanism.
- Do not rely on CORS as CSRF protection.

Add tests for:
- Valid access JWT.
- Invalid JWT.
- Expired JWT.
- Wrong token type.
- Refresh rotation.
- Refresh reuse.
- Revoked session.
- Expired session.
- Logout.
- Concurrent refresh requests.
- Inactive user.

Document the authentication lifecycle.
```

## Prompt 4 — React authentication integration

```text
Implement Google authentication in the Toothwallet React application.

Technology:
- React
- TypeScript
- Vite
- @react-oauth/google
- Existing routing and API client (reuse if present)

Install @react-oauth/google if missing.

GOOGLE CONFIGURATION

Use:
VITE_GOOGLE_CLIENT_ID

Create GoogleOAuthProvider at the application root.

LOGIN

Implement:
- Google login button.
- Loading state.
- Error state.
- Login success handling.

On success:
1. Receive Google credential.
2. Send it to POST /api/v1/auth/google.
3. Receive application access token and user.
4. Store access token in React memory.
5. Store user in authentication state.
6. Let the browser retain the refresh cookie.
7. Navigate to the authenticated application.

AUTH STATE

Implement:
- AuthProvider.
- useAuth hook.
- Auth state.
- Current user.
- Access token.
- isAuthenticated.
- isLoading.
- login.
- logout.
- refreshSession.

API CLIENT

Create or extend an API client.

Requirements:
- Attach access JWT as Authorization: Bearer.
- Set credentials: include for cookie-based endpoints.
- Handle 401 responses.
- Attempt one refresh when appropriate.
- Retry the original request only once.
- Prevent concurrent refresh requests from triggering multiple rotations.
- If refresh fails, clear in-memory authentication state.
- Avoid infinite retry loops.

SESSION RESTORATION

On application startup:
1. Call POST /api/v1/auth/refresh.
2. If successful, restore access token.
3. Fetch GET /api/v1/auth/me.
4. If unsuccessful, initialize an unauthenticated state.

LOGOUT

1. Call POST /api/v1/auth/logout.
2. Clear access token from memory.
3. Clear user state.
4. Navigate to login.

ROUTING

Implement:
- Public routes.
- Protected routes.
- Loading state while restoring a session.
- Redirect unauthenticated users.

UI REQUIREMENTS

- Follow existing Toothwallet design conventions.
- Keep authentication UI simple.
- Provide a clear Continue with Google button.
- Do not add unnecessary authentication screens.
- Show understandable error messages.
- Do not expose backend or Google error details.

SECURITY:
- Never store access or refresh tokens in localStorage.
- Never store Google credentials persistently.
- Do not log credentials.
- Do not trust user profile data returned by the frontend.

TESTS:
- Login success.
- Login failure.
- Session restoration.
- Expired access token.
- Refresh success.
- Refresh failure.
- Concurrent 401 requests.
- Logout.
- Protected routes.
```

## Prompt 5 — Authentication testing and security review

```text
Perform a comprehensive authentication testing and security review for Toothwallet.

Do not immediately refactor code.

First inspect the complete implementation.

BACKEND TESTS

Verify:
- Google token verification.
- User creation.
- Existing user login.
- Duplicate identity handling.
- JWT signing and validation.
- Access token expiration.
- Refresh token rotation.
- Refresh reuse detection.
- Session revocation.
- Logout.
- Cookie configuration.
- CSRF protection.
- CORS.
- DTO validation.
- Inactive user handling.

FRONTEND TESTS

Verify:
- Google login.
- Application session creation.
- Access token memory storage.
- Session restoration after page refresh.
- API Authorization header.
- Refresh retry.
- Concurrent 401 handling.
- Logout.
- Protected routes.

SECURITY REVIEW

Specifically look for:
- Token leakage.
- XSS exposure.
- CSRF vulnerabilities.
- Open redirects.
- Incorrect JWT verification.
- Missing audience validation.
- Incorrect issuer validation.
- Token type confusion.
- Refresh token reuse.
- Race conditions.
- Account takeover via automatic email linking.
- Sensitive information in logs.
- Excessive CORS permissions.
- Missing rate limiting.

Add appropriate rate limiting to public authentication endpoints.

Use test doubles for Google verification in automated tests. Keep a separate documented manual Google OAuth smoke test.

DELIVERABLES

1. Test results.
2. Security findings ranked by severity.
3. Fixes for confirmed vulnerabilities.
4. Updated API documentation.
5. Manual testing checklist.
6. Known limitations.
7. Final acceptance report.

Do not claim security certification or absolute security.
```

## Final acceptance criteria

Authentication is complete only when all of these scenarios work:

- [ ] New user can register through Google.
- [ ] Existing user can log in through Google.
- [ ] Invalid Google token is rejected.
- [ ] Wrong Google Client ID is rejected.
- [ ] Unverified email is rejected.
- [ ] User is persisted in MongoDB.
- [ ] Duplicate user identities are prevented.
- [ ] Access JWT protects backend endpoints.
- [ ] Expired access JWT can be refreshed.
- [ ] Refresh token rotates correctly.
- [ ] Refresh token reuse is detected.
- [ ] Page refresh restores authentication.
- [ ] Logout revokes the session.
- [ ] Expired/revoked sessions cannot be restored.
- [ ] No JWT is stored in localStorage.
- [ ] No secrets are exposed in frontend bundles.
- [ ] Automated tests pass.

```

```
