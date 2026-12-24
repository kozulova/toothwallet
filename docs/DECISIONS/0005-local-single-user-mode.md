# ADR 0005: Local single-user development mode

**Status:** Replaced by [0006](0006-google-sign-in.md) and [0007](0007-family-management.md) for the API and web app. The MCP server still works this way · **Date:** 2026-12-22

## Context

The MVP has no registration, login or authorization, and assumes one local user. The brief also requires that authentication and multi-user support can be added without rewriting business logic. Dental records are sensitive even on a personal computer.

## Decision

1. Every document has an `ownerId`, and every repository method requires one.
2. Every service call receives a `RequestContext` with `ownerId` and `source`.
3. The entry points supply a fixed owner from `LOCAL_OWNER_ID`. Only they know that there is one user.
4. There is no `users` collection, user module, role or permission.
5. The API and MongoDB listen on `127.0.0.1` only. The API checks `Host` and `Origin`. MCP uses STDIO.

## Alternatives

- **No owner until it is needed.** Less code now, but later every query, index and service signature would change, and a single missed filter would leak data between users.
- **A simple password or token.** It would look like security without providing it, and the brief excludes authentication.
- **Full authentication now.** Outside the scope.
- **A fake user module.** Code that would be thrown away.

## Consequences

- Adding authentication means changing how the context is created, plus a `users` module and a one-time ownership update.
- Tests can use two different owners from the start. Every repository has a test showing that one owner cannot reach another's records.
- Anyone with access to the computer account can read the data. Disk encryption is recommended in the README.
- The application must not be deployed publicly in this form. The API refuses to start if `API_HOST` is not a loopback address.
- `ownerId` is slightly redundant while there is one user. This is the accepted cost.
