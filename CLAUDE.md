# Toothwallet: Development Guidelines

Toothwallet is a personal dental history and expense tracking application. Tagline: "Your dental history. Your expenses. Your control."

The product name is **Toothwallet**, one word. Do not use any other form of the name in code, UI, documents or commits. Package scope: `@toothwallet/*`.

## Status

The foundation, the data layer, the REST API, the web app, file storage, the PDF export and the MCP server are done. The PWA is not. Signing in and family management are in progress, one step at a time, see the roadmap. Follow [docs/ROADMAP.md](docs/ROADMAP.md) one phase at a time and stop at the end of each phase for review.

## Read before working

| Working on | Read |
|---|---|
| Anything | `docs/ARCHITECTURE.md` |
| Behaviour or rules | `docs/REQUIREMENTS.md` |
| Stored data | `docs/DATA_MODEL.md` |
| REST endpoints | `docs/API_SPEC.md` |
| MCP tools | `docs/MCP_SPEC.md`, `docs/VOICE_AGENT_FLOW.md`, `docs/TOOTHWALLET_AGENT_INSTRUCTIONS.md` |
| Screens and navigation | `docs/UI_UX_SPEC.md`, `docs/USER_FLOWS.md` |
| Components and styling | `docs/DESIGN_SYSTEM.md` |
| Running, CI, hosting | `docs/DEPLOYMENT.md` |
| Signing in, tokens, sessions | `docs/AUTHENTICATION.md` |
| Security findings and limits | `docs/SECURITY_REVIEW.md` |
| Known limits and debt | `docs/QUALITY_REPORT.md` |
| Changing a decision | `docs/DECISIONS/` |

If code and documents disagree, stop and point it out. Update documents in the same change as the behaviour they describe.

## Structure

```text
apps/api  apps/mcp  apps/web
packages/domain  packages/shared  packages/application  packages/database  packages/config
```

- `domain` holds rules without input or output. `application` holds the services. Neither imports NestJS, Mongoose or MCP code.
- `shared` holds Zod schemas and types for data that crosses a boundary.
- `apps/api` and `apps/mcp` parse input, build a `RequestContext`, call one service and map the result. Nothing more.
- Only `database` imports Mongoose.
- `apps/web` imports only `shared` and `domain`.
- New services are added to `createServices` in `application`, so REST and MCP both get them.
- In `application`, services use repositories, not other services. Responses are built in `RecordViews`, field by field.

## Rules that must not be broken

**Money**
- Never use `number`, `parseFloat` or `Number()` for amounts. The one exception is chart coordinates.
- Decimal strings everywhere, `Decimal128` in MongoDB. Check them with `normalizeAmount`; let MongoDB sum them.
- Never add, compare or sort amounts in different currencies. Every aggregation of amounts groups by `currency`.

**Dates**
- Visit and expense dates are `YYYY-MM-DD` strings. Do not convert them to `Date`.
- Get the current time from the `Clock` port in `application`.

**Ownership**
- `RequestContext` is the first argument of every service method.
- Only `AccessTokenGuard` in `apps/api` and `create-server.ts` in `apps/mcp` decide whose records a request is about.
- Every endpoint is protected. Use `@Public()` only for one that must work without signing in.
- In the web app, call the API only through `lib/api-client.ts`. Never store a token, and never log one.
- Every repository method takes `familyId` first and filters by it. Never accept it from a client.
- Visits, expenses and files belong to a family member. Only `decideMember` in `application/support/rules.ts` decides which one.
- Never choose a member silently if there are several, in a form or for an agent. Teeth and exports always concern exactly one.

**Teeth**
- FDI numbers only: permanent 11–18, 21–28, 31–38, 41–48, baby teeth 51–55, 61–65, 71–75, 81–85. Use the tables in `domain`.
- Show the tooth name with the number when the user selects or confirms a tooth.

**UI**
- Use design tokens, never raw colors. Reuse the components in `docs/DESIGN_SYSTEM.md` before creating new ones.
- Format amounts only with `MoneyText` and `CurrencyTotals`.
- Forms use `schemaResolver` with a schema from `shared`, plus `Form` and `FormField`. Do not write validation rules in a form.
- Do not show controls for features that do not work yet.
- Every screen has loading, error and empty states and works at 360 px and by keyboard.

**Deletion**
- Deleting a record never deletes another. Remove the links instead.

**MCP**
- Never write to stdout except through the SDK. No `console` calls.
- Never save records from a `prepare_*` tool. Only the `confirm_*` tools save, through `DraftService`.
- `docs/VOICE_AGENT_FLOW.md` is replayed by a test, and the agent instructions exist in code and in `docs/`. Change both together.
- Never treat a tool argument as the user's consent. `apps/mcp/src/ask-user.ts` asks the user.
- Register tools with `ToolRegistry`, so all validate, fail and log in the same way.
- Do not add edit, delete or network-exposed tools without a new ADR.

**Privacy**
- Do not log notes, amounts, names, addresses or file names.
- Do not commit real dental data. Use invented data in tests, seeds and screenshots.
- Keep services on `127.0.0.1`.

**Medical scope**
- No diagnosis, interpretation or treatment advice in features, text or tool descriptions.

## Code style

- TypeScript `strict`, ESM. No `any` without a comment explaining it. Named exports.
- Define input types with Zod in `shared` and infer the TypeScript types.
- Throw `DomainError` with a code from `docs/API_SPEC.md`. Do not throw HTTP errors from `domain` or `application`.
- Operations inside `UnitOfWork.run` are sequential. No `Promise.all`.
- Files in `kebab-case`, types and classes in `PascalCase`, enum values in lowercase `snake_case`.
- UI text comes from the translation file.
- Comments explain why, not what.
- Do not add a port, abstraction or dependency until something needs it. Mention new dependencies when you propose them.

## Tests

- New business rule: unit test in `domain` or `application`.
- Query operators such as `$gte` need `trusted()`. Only use it with values converted by the repository.
- New query or aggregation: integration test on a real replica set, including a second family.
- New endpoint or tool: success, validation failure and not-found cases. In `apps/api`, use the `ok` helper, which also checks the response against its schema.
- New endpoint: use `@Documented` with its `body`, `query` and `response` schemas.
- Money tests include a currency with no decimals (JPY) and one with three (KWD).
- Use requirement IDs in test names where they apply, for example `EXP-7`.

## Commands

| Command | Purpose |
|---|---|
| `pnpm install` | Install dependencies |
| `pnpm db:up` / `pnpm db:down` | Start or stop MongoDB. Starting also initializes the replica set and indexes |
| `pnpm db:indexes` | Create or update indexes after changing a schema |
| `pnpm db:seed` | Add sample data to an empty database. `--reset` deletes all records first |
| `pnpm db:migrate` | Convert records of an older version, after a backup |
| `pnpm dev` | Run the API and web app with reload. Waits for MongoDB and creates the indexes |
| `pnpm build` | Build everything, including the MCP server |
| `pnpm lint` / `pnpm lint:fix` | ESLint, including dependency rules, and Prettier |
| `pnpm typecheck` | Type check, including tests |
| `pnpm test` | Unit, integration and MCP tests |
| `pnpm check` | All checks and the build |
| `pnpm backup` / `pnpm restore <folder>` | Save or bring back all records and files. `--replace` overwrites existing records |
| `pnpm files:clean` | Count uploaded files that no record uses. `--delete` deletes them |
| `pnpm mcp:inspect` | Try the MCP server in MCP Inspector |

`pnpm test:e2e` is added in a later phase.

Before finishing a task, run `pnpm check`. GitHub Actions runs `pnpm lint` and `pnpm test`, but not the type check of the tests and the web app, nor the web build.
