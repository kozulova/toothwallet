# PROMPT 11 — TOOTHWALLET LOCAL RUN AND DEPLOYMENT PREPARATION

Act as a Senior DevOps Engineer.

Prepare Toothwallet for local development and a future low-cost deployment.

Read:

- CLAUDE.md
- README.md
- docs/ARCHITECTURE.md
- docs/ROADMAP.md

## 1. Local development

Ensure that a developer can run:

pnpm install
docker compose up -d
pnpm dev

The following services should start:

- React frontend.
- NestJS API.
- MongoDB.
- MCP server when explicitly started.

Document all required environment variables.

## 2. Local database

Provide:

- MongoDB setup.
- Replica set configuration if needed.
- Seed data.
- Database reset instructions.
- Backup and restore instructions.

## 3. Deployment preparation

Evaluate low-cost deployment options:

- Frontend: Vercel.
- Backend: Render or Railway.
- Database: MongoDB Atlas.
- File storage: Cloudflare R2.
- CI/CD: GitHub Actions.

Check current platform capabilities and pricing before recommending a specific configuration.

Do not deploy Kubernetes, Redis, Kafka or microservices.

Do not expose the local unauthenticated MCP server publicly.

## 4. CI/CD

Configure GitHub Actions to:

- Install dependencies.
- Run lint.
- Run TypeScript checks.
- Run tests.
- Build frontend.
- Build backend.
- Build MCP server.

Do not deploy if required checks fail.

## 5. Documentation

Update:

- README.md
- .env.example
- docs/ROADMAP.md
- docs/ARCHITECTURE.md

Provide exact setup and troubleshooting instructions.

Clearly distinguish:

- Implemented.
- Tested.
- Requires configuration.
- Not implemented.

Do not claim deployment success without verification.
