# PROMPT 3 — TOOTHWALLET MONOREPO SETUP

Act as a Senior Full-Stack Engineer.

Read all project documentation, especially:

- CLAUDE.md
- docs/ARCHITECTURE.md
- docs/ROADMAP.md
- docs/UI_UX_SPEC.md

Set up the Toothwallet monorepo from scratch.

## 1. Project structure

Create:

toothwallet/
apps/
web/
api/
mcp/
packages/
domain/
application/
database/
shared/
config/
docs/
docker-compose.yml
package.json
pnpm-workspace.yaml
tsconfig.base.json
.gitignore
.env.example
README.md
CLAUDE.md

## 2. Technology

Use:

- Node.js LTS.
- TypeScript.
- pnpm workspaces.
- React + Vite.
- NestJS.
- MongoDB.
- Mongoose.
- Official MCP TypeScript SDK.
- ESLint.
- Prettier.
- Vitest or Jest.

Check current official documentation before choosing package versions and MCP SDK APIs.

## 3. Requirements

1. Configure pnpm workspaces.
2. Configure shared TypeScript settings.
3. Set up React application.
4. Set up NestJS API.
5. Create MCP application skeleton.
6. Create shared packages.
7. Configure environment variable validation.
8. Configure Docker Compose with MongoDB.
9. Configure MongoDB replica set if transactions are needed.
10. Add health check endpoint.
11. Add development scripts.
12. Add build, lint and test scripts.

## 4. Architecture rules

- Modular monolith.
- Shared application services.
- No duplicated business logic.
- Database schemas in packages/database.
- Domain rules in packages/domain.
- Application use cases in packages/application.
- MCP and REST API must reuse application services.
- No direct database access from MCP tool handlers.
- Avoid circular dependencies.
- Avoid unnecessary abstractions.

Keep the system single-user for the initial learning MVP.

Do not implement authentication.

## 5. Expected result

The following commands should work:

pnpm install
pnpm dev
pnpm build
pnpm lint
pnpm test

The web application should run locally.

The API should expose a health endpoint.

MongoDB should be accessible locally.

MCP should have a runnable skeleton.

Run all checks and fix errors.

Update README.md with exact local setup instructions.

Do not implement business features yet.

Use Toothwallet consistently in package metadata and project configuration.
