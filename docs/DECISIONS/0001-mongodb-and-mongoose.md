# ADR 0001: MongoDB and Mongoose

**Status:** Proposed · **Date:** 2026-12-22

## Context

Toothwallet stores visits with a variable number of treatments, along with expenses, clinics, file metadata and temporary drafts. Learning MongoDB is one of the project's goals, and the brief specifies MongoDB and Mongoose. The data also has relational aspects: expenses refer to visits, visits refer to clinics, and money must be exact.

## Decision

1. Use MongoDB with Mongoose, inside `packages/database` only.
2. Embed treatments and dentist details in visits. Keep clinics, visits, expenses, attachments and drafts as separate collections.
3. Store amounts as `Decimal128` and calendar dates as `YYYY-MM-DD` strings.
4. Run MongoDB as a **single-node replica set**, including locally, because transactions require one.
5. Use Mongoose directly rather than through `@nestjs/mongoose`, so the MCP server can use the same repositories without NestJS.

## Alternatives

- **PostgreSQL.** Foreign keys, `numeric` and simple transactions suit expenses very well. With a free choice it would be a strong candidate. Not chosen because working with MongoDB is a goal and nothing here exceeds what it can do.
- **SQLite.** The simplest local setup, but further from the learning goal and from a later hosted version.
- **Everything embedded in one document per user.** Simple reads, but unbounded growth and awkward expense queries.
- **Standalone MongoDB without transactions.** Slightly easier setup, but committing a draft could then leave a visit without its expenses.

## Consequences

- A visit and its treatments are read and written as one document.
- `$sum` over `Decimal128` gives exact totals.
- The database does not enforce references. `application` checks them, and deletions remove links in a transaction.
- `Decimal128` must be converted to a string at the repository boundary. Repository tests cover this.
- First-time setup includes initializing the replica set, which Docker Compose does automatically.
