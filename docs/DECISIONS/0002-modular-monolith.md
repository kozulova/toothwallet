# ADR 0002: Modular monolith

**Status:** Proposed · **Date:** 2026-12-22

## Context

One developer is building a small application with two entry points, a REST API and an MCP server, which must follow identical rules. The code should stay maintainable and allow authentication to be added later, at low infrastructure cost.

## Decision

Build a modular monolith in a pnpm monorepo:

- `packages/domain` holds rules without input or output, such as teeth, money and dates.
- `packages/application` holds the application services, in plain TypeScript, and defines the ports they need.
- `packages/database` implements those ports with Mongoose.
- `packages/shared` holds Zod schemas and types used on both sides of a boundary, including the browser.
- `packages/config` loads and validates environment variables.
- `apps/api`, `apps/mcp` and `apps/web` are thin.
- `application` has one service per feature. Services depend on repository ports, not on each other. An earlier version of this ADR planned two tiers of modules with separate services for reading, statistics and deletion; while building the REST API this turned out to split each feature without need.
- ESLint enforces the boundaries in CI.

## Alternatives

- **Business logic in NestJS modules.** The usual NestJS approach with less wiring. The MCP server would then have to start a NestJS application context, whose default logger writes to stdout and would need careful handling on STDIO. Business logic would also be tied to the framework.
- **Microservices.** Network calls, deployment work and distributed transactions with no benefit at this size.
- **A single application without packages.** Faster to start, but nothing would prevent an MCP handler from importing a Mongoose model.
- **Full tactical DDD or CQRS** with aggregates, events and command buses. More structure than these rules need.

## Consequences

- Business rules are tested without a database or framework.
- A new entry point, such as a CLI, reuses everything.
- NestJS is used for HTTP concerns only, so the project shows less of its module system than a typical NestJS application. This is a real trade-off for a portfolio.
- Some mapping code is needed between documents, domain objects and responses.
- A monorepo build needs initial setup, handled in phase 0.
