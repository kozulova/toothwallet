# Toothwallet: Architecture

## 1. Summary

Toothwallet is a **modular monolith in a monorepo**. All business logic lives in two framework-free packages, `domain` and `application`. Two thin applications sit on top of it: a NestJS REST API for the web app, and an MCP server for AI agents. Both run the same services against the same MongoDB.

```mermaid
flowchart TB
    User([User])
    Agent["AI agent / MCP host"]
    Web["apps/web<br/>React PWA"]
    Api["apps/api<br/>NestJS REST"]
    Mcp["apps/mcp<br/>MCP server, STDIO"]
    Core["packages/application<br/>packages/domain, packages/shared"]
    Infra["packages/database<br/>Mongoose"]
    Db[("MongoDB")]
    Files[("Local disk")]

    User --> Web
    User --> Agent
    Web -->|HTTP JSON| Api
    Agent -->|STDIO| Mcp
    Api --> Core
    Mcp --> Core
    Infra -.->|implements ports| Core
    Infra --> Db
    Api -->|file storage| Files
```

The API and MCP server are separate processes. The MCP server does not call the REST API, so an agent works even when the web app is not running. MongoDB must be running for both.

## 2. Repository layout

```text
toothwallet/
├── apps/
│   ├── api/                 NestJS: controllers, error filter, Swagger, startup
│   ├── mcp/                 MCP tools, STDIO entry point
│   └── web/                 React application
├── packages/
│   ├── domain/              Rules without input or output: errors, FDI teeth, currencies, money, dates
│   ├── shared/              Zod schemas and types for data that crosses a boundary
│   ├── application/         Application services and the ports they need
│   ├── database/            MongoDB connection, Mongoose schemas, repositories
│   └── config/              Environment loading and validation
├── docs/
├── .github/                 Lint workflow
├── docker-compose.yml       MongoDB as a single-node replica set
├── CLAUDE.md
└── package.json
```

### Dependency rules

| Package | Workspace packages it may import | Must not import |
|---|---|---|
| `domain` | None | NestJS, Mongoose, MCP SDK, Node.js APIs |
| `shared` | `domain` | NestJS, Mongoose, MCP SDK, Node.js APIs |
| `application` | `domain`, `shared` | NestJS, Mongoose, MCP SDK |
| `database` | `domain`, `shared`, `application`; `config` for its command-line scripts only | NestJS, MCP SDK |
| `config` | None | NestJS, Mongoose, MCP SDK |
| `apps/api` | All; `database` and `config` at startup only | Mongoose, MCP SDK |
| `apps/mcp` | All; `database` and `config` at startup only | Mongoose, NestJS |
| `apps/web` | `domain`, `shared` | NestJS, Mongoose, MCP SDK, Node.js APIs |

`domain` and `shared` run in the browser as well as in Node.js.

Three things enforce this: pnpm does not resolve undeclared dependencies, TypeScript project references reject cycles, and `no-restricted-imports` rules in `eslint.config.js` repeat the table above. The rule that MCP handlers never touch MongoDB is therefore a build failure, not a convention.

## 3. Modules inside `application`

One service per feature, each in its own folder:

| Service | Responsibility |
|---|---|
| `ClinicService` | List, read, create, edit and delete clinics. Refuses to delete one that is in use |
| `VisitService` | The same for visits and their treatments; dentist suggestions |
| `ToothService` | Treated teeth and the history of one tooth |
| `ExpenseService` | The same for expenses; summary by currency, category and month |
| `AttachmentService` | File descriptions and links |
| `FileService` | Upload, open and delete files; find unused ones. Built only by `apps/api`, so the MCP server cannot reach file contents |
| `DashboardService` | Overview page data |
| `ExportService` | The dental history as one document, used by the JSON and the PDF export |
| `HealthService` | Availability |
| `DraftService` | Prepare, confirm and cancel records of AI agents |

**Services depend on repositories, not on each other.** Records refer to each other in both directions (deleting a visit changes expenses, showing an expense needs its visit), so services that called each other would soon form cycles. Repositories are the shared layer instead. `DraftService` is the one exception: it calls the `check` and `create` methods of other services, so that AI-created records follow the same rules.

`RecordViews` turns records into responses and adds data from related records. It loads related records in batches, so a page of visits costs a fixed number of queries. Fields are listed one by one, so internal ones such as `ownerId` and `storageKey` cannot reach a response.

### Service shape

```ts
interface RequestContext {
  ownerId: string;
  source: 'web' | 'mcp';
}

class VisitService {
  constructor(
    private readonly repositories: Repositories, // ports
    private readonly views: RecordViews,
    private readonly unitOfWork: UnitOfWork,     // port
    private readonly clock: Clock,               // port
  ) {}

  create(context: RequestContext, input: CreateVisitInput): Promise<VisitDetailDto> { /* ... */ }
}
```

- Services are plain classes with constructor injection and no decorators.
- `RequestContext` is always the first argument. Services never read a global user.
- Services return response types from `shared`, so REST and MCP answer in the same way. Mongoose documents never leave `database`.

### Ports

`ClinicRepository`, `VisitRepository`, `ExpenseRepository`, `AttachmentRepository`, `AgentDraftRepository`, `AgentAuditLogRepository`, `DatabaseProbe`, `FileStorage`, `UnitOfWork`, `Clock`.

Repository ports, `UnitOfWork` and `DatabaseProbe` are implemented in `database`. `FileStorage` is implemented in `apps/api`, the only application that handles file contents; the MCP server reads attachment metadata only. The PDF has no port: `apps/api` turns the document of `ExportService` into pages, as another output format next to JSON.

A port exists only where `application` must reach something external. Services themselves have no interfaces, since each has one implementation.

## 4. Sharing services between REST and MCP

`application` exports one function that builds every service from its ports:

```ts
const database = new Database({ uri: env.MONGODB_URI });
database.connect();
const services = createServices({ database });
```

- `apps/api` calls it once at startup. `ServicesModule` registers each service as a NestJS provider, with the service class as the token. The feature modules (`VisitsModule`, `ExpensesModule` and so on) contain only controllers, which use `@Inject(VisitService)`.
- `apps/mcp` calls it once at startup and passes the services to the tool registrations.
- `Database.connect` returns at once and retries in the background, so both applications start without MongoDB and report it as unavailable.

Each entry point does four things only: parse input with a `shared` schema, build a `RequestContext`, call one service, and map the result or error. A business rule found in a controller or tool handler is a bug.

**Where validation happens**

| Layer | Checks |
|---|---|
| Web form | `shared` schema, for fast feedback |
| REST and MCP entry | `shared` schema: shape, formats, FDI numbers, currency codes, decimal places |
| `application` | Rules that need data or time: references exist, dates are not in the future, draft state |
| Mongoose | Last line of defence: required fields, enums, strict mode |

## 5. Request flows

**Web write:** form → `POST /api/v1/visits` → validation → `VisitService.create` → repository → MongoDB. TanStack Query then invalidates visits, statistics and teeth.

**AI write:** two phases, described in [MCP_SPEC.md](MCP_SPEC.md) and [ADR 0004](DECISIONS/0004-two-phase-ai-writes.md). Confirming calls the same `ClinicService`, `VisitService` and `ExpenseService` methods as the web app, inside one transaction.

**Transactions.** `UnitOfWork.run(fn)` wraps a MongoDB transaction. It is used in two places: preparing, confirming and cancelling drafts, and deleting a visit or expense together with the links to it. Mongoose's `transactionAsyncLocalStorage` option carries the session, so repositories need no session argument. Operations inside a transaction run one after another, never with `Promise.all`.

## 6. Key design decisions

The five decisions below have ADRs:

| ADR | Decision |
|---|---|
| [0001](DECISIONS/0001-mongodb-and-mongoose.md) | MongoDB and Mongoose, run as a single-node replica set |
| [0002](DECISIONS/0002-modular-monolith.md) | Modular monolith with framework-free business logic |
| [0003](DECISIONS/0003-mcp-server-architecture.md) | MCP as a separate process that reuses the application services |
| [0004](DECISIONS/0004-two-phase-ai-writes.md) | Prepare and commit for every AI write |
| [0005](DECISIONS/0005-local-single-user-mode.md) | Local single-user mode with an owner on every record |

The remaining questions from the brief:

### Embedding and collections

Treatments and dentist details are embedded in the visit. They have no meaning outside it, are always read with it, and are small and bounded. Clinics, visits, expenses, attachments and drafts are separate collections because each is listed, filtered or expired on its own. Details: [DATA_MODEL.md](DATA_MODEL.md).

### Visits and expenses

An expense holds an optional `visitId`. A visit does not hold a list of expenses. An expense without a visit can hold its own `clinicId`; with a visit, the clinic is always the visit's, so the two can never disagree. This allows expenses without a visit, several payments for one visit, and statistics that query one collection.

### Attachments

File bytes go to local disk and metadata goes to MongoDB, behind a `FileStorage` port.

| Option | Verdict |
|---|---|
| Local disk | **Chosen.** Free, simple, easy to back up, replaceable by object storage later |
| GridFS | Bloats database backups and adds streaming code without a benefit here |
| Base64 in documents | Hits the 16 MB document limit and slows every read |

- `FileStorage` has the operations of object storage: `put`, `get` and `delete` by key, and `list` by prefix. `LocalFileStorage` is the only implementation. For Cloudflare R2 or S3, add a class with the same operations and choose it in `services.module.ts`; no service changes. Files would still be served through the API, not through public addresses.
- Key: `<ownerId>/<random UUID>`, below `ATTACHMENTS_DIR`. The user's file name is metadata only and never part of a path. The folder has mode `700` and files `600`.
- A file is accepted only if its extension, the type declared by the browser and its first bytes agree. The rules are in `packages/domain/src/files.ts`; the web app uses the same ones before uploading.
- The limit of 20 MB is a constant in the same file, so the web app, the API and the messages cannot disagree. Uploads are held in memory while they are checked.
- Upload: write the file, then the document. Delete: remove the document, then the file. A crash can leave an unused file but never a record pointing at nothing. `pnpm files:clean` finds unused files older than an hour and deletes them only with `--delete`.
- Files are served with their verified type, `X-Content-Type-Options: nosniff` and a safe `Content-Disposition`. `Cross-Origin-Resource-Policy: same-origin` stops other websites from embedding them. SVG and HTML are not accepted because they can carry scripts.

### Money and currencies

| Place | Representation |
|---|---|
| JSON, forms, MCP | Decimal string plus code: `{ "amount": "120.50", "currency": "EUR" }` |
| `domain`, `application` | Decimal string. `normalizeAmount` checks it as text |
| MongoDB | `Decimal128`, summed exactly by `$sum` |
| Charts | Converted to `number` for drawing only; labels use the original string |

Amounts are only ever checked, stored and summed, and MongoDB does the summing, so no decimal library is needed. `domain` holds a static table of ISO 4217 codes and their decimal places. Every aggregate groups by currency, and no function accepts two currencies. Conversion could later be added as a separate, explicit feature that stores the rate and date used.

Integer minor units were the main alternative. They are equally exact, but every read, write and aggregation would need the currency's decimal places to be interpreted correctly.

### Future authentication

Already in place in the MVP: `ownerId` on every record and at the front of every owner-scoped index, `RequestContext` in every service call, and repositories that require an owner.

To add authentication later:

1. Add a `users` module and collection.
2. Replace the `requestContext` middleware in `apps/api` with one that reads the session.
3. Replace the fixed context in `apps/mcp` with one derived from the authorized token, and add an HTTP transport.
4. Assign the local owner's records to the first real user.

Services, repositories and the data model stay as they are. Production security work such as rate limiting, audit logs and encryption would be planned at that point.

## 7. Web application

| Route | Page |
|---|---|
| `/` | Overview |
| `/history` | Dental History: visit timeline |
| `/history/teeth`, `/history/teeth/:toothNumber` | Tooth chart and tooth history |
| `/history/files` | All files |
| `/visits/new`, `/visits/:id`, `/visits/:id/edit` | Visit form and details |
| `/expenses`, `/expenses/new`, `/expenses/:id/edit` | Expenses |
| `/clinics`, `/clinics/new`, `/clinics/:id/edit` | Clinics |
| `/settings`, `/settings/export` | Settings and PDF export |

Screens and behavior are defined in [UI_UX_SPEC.md](UI_UX_SPEC.md), components in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

- Code is organized by feature:

  | Folder in `apps/web/src` | Content |
  |---|---|
  | `pages` | One file per screen, loaded when first opened |
  | `features/<name>` | Forms, lists and API hooks of one feature |
  | `components` | Shared components; `components/ui` holds shadcn/ui |
  | `hooks`, `lib` | Shared hooks; API client, formatting, settings, form validation |
  | `testing` | Mock data and a fake API for tests |

- Forms validate with the API's own Zod schemas through `schemaResolver`, so no rule is written twice. Form errors are codes that are translated where they are shown.
- After any change, all loaded data is fetched again. Records appear in many places, and the data is local and small.
- Server data lives in TanStack Query, form state in React Hook Form, filters in the URL. There is no global state library. Preferred currency, date format and theme are kept in `localStorage`, with defaults if it is unavailable; they could move to the server with user accounts.
- The web app never adds or compares money. Totals come from the API.
- UI text goes through `react-i18next` with one English file from the start. Dates and amounts are formatted with `Intl`.
- The PWA caches the application shell only. API responses are never cached by the service worker, so dental data does not linger in browser storage. Without the API, the app shows a clear "not connected" state.

## 8. Errors

`domain` and `application` throw `DomainError` with a stable `code`. Entry points translate it:

- REST: `application/problem+json` (RFC 9457) with `code`, `requestId` and field errors.
- MCP: a tool result with `isError: true` and the same `code`.

Unexpected errors become `INTERNAL_ERROR`, are logged in full and never expose internals. The complete code list is in [API_SPEC.md](API_SPEC.md#error-codes).

## 9. Logging

Pino, JSON, one line per event with `requestId`, `source`, operation, duration and outcome. Notes, amounts, names, addresses and file names are never logged; record IDs are.

The MCP server logs to **stderr** only. On STDIO, stdout belongs to the protocol, and one stray `console.log` breaks the connection. Lint forbids `console` in `apps/mcp` and all shared packages.

## 10. Local safety

There is no authentication, so reachability is the control. A web page in the same browser can still try to call `localhost`, which is why loopback alone is not enough.

| Measure | Protects against |
|---|---|
| API and MongoDB bind to `127.0.0.1` | Other devices on the network |
| `Host` header must be on an allowlist | DNS rebinding |
| Requests that change data must have an allowed `Origin`, or none | Cross-site form posts, including file uploads |
| `Cross-Origin-Resource-Policy: same-origin` and `X-Frame-Options` on every response | Other sites showing files in their pages |
| No CORS headers; the Vite proxy keeps development same-origin | Other sites reading responses |
| MCP over STDIO only | Network access to the MCP server |
| File content checks and generated paths | Disguised files and path traversal |

The API must not be deployed to a public host in this form. [DEPLOYMENT.md](DEPLOYMENT.md) lists what is missing.

## 11. Testing

| Level | Tool | Covers |
|---|---|---|
| Unit | Vitest | `domain`, `shared`, `config` and `application` with in-memory fakes: money, FDI, dates, draft states |
| Integration | Vitest, `mongodb-memory-server-core` replica set | Repositories, aggregations, transactions |
| API | Vitest, Supertest | Status codes, error format, Host and Origin checks, uploads with real files, text of the PDF |
| MCP | Vitest, MCP SDK client over STDIO | Tool contracts, two-phase flow, the user's answers, clean stdout |
| Web | Vitest, Testing Library, a fake API | Forms, uploads, states and the tooth chart |
| End-to-end | Playwright | Main journeys at 360 and 1280 px |

Most tests belong in `domain` and `application`, where they run in milliseconds.

## 12. Versions

Exact versions are in `pnpm-lock.yaml`. Versions used by several packages are set once in the `catalog` of `pnpm-workspace.yaml`. pnpm does not install releases less than a day old, as protection against compromised packages.

| Tool | Line | Note |
|---|---|---|
| Node.js | 26 (Active LTS) | Minimum 24.15. Node 24 is in maintenance |
| pnpm | 12 | Workspaces. Set by `packageManager` in `package.json` |
| TypeScript | **6.0.x** | TypeScript 7 is out, but `typescript-eslint` 8 supports only versions below 6.1. Upgrade when it does |
| NestJS | 12 | Packages are ESM; accepts Zod schemas directly in `@Body` and `@Query` |
| `@nestjs/swagger` | 12 | Contains Standard Schema conversion. `nestjs-zod` is not used; its peer range excludes NestJS 12 |
| Mongoose | 9 | Used directly in `database`. `@nestjs/mongoose` would tie persistence to NestJS |
| MongoDB | 8.3 | Docker image `mongo:8.3`, single-node replica set. Tests use the same line. MongoDB 9.0 exists; move Docker and tests together |
| Zod | 4 | Required by the MCP SDK |
| MCP SDK | `@modelcontextprotocol/server` 2 | Replaces the older `@modelcontextprotocol/sdk` package |
| React / Vite / React Router | 19 / 8 / 8 | |
| Tailwind CSS / Recharts | 4 / 3 | |
| Vitest | 5 | |

All packages use ESM.

**Libraries added to the requested stack**

| Library | Reason |
|---|---|
| `pdfkit` | PDF generation without a headless browser |
| `@expo-google-fonts/noto-sans` | The Noto Sans font files embedded in the PDF. Nothing else of it is used |
| `pino`, `nestjs-pino` | Structured logging |
| `react-i18next` | Adding languages later without touching components |
| `radix-ui`, `cmdk`, `sonner`, `class-variance-authority`, `tw-animate-css` | Used by the shadcn/ui components, which are copied into `apps/web/src/components/ui` |

## 13. Configuration

`.env.example` lists all variables.

| Variable | Default | Used by |
|---|---|---|
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/toothwallet?replicaSet=rs0` | API, MCP |
| `ATTACHMENTS_DIR` | `data/attachments`, relative to the repository root | API |
| `LOCAL_OWNER_ID` | `000000000000000000000001` | API, MCP |
| `LOG_LEVEL` | `info` | API, MCP |
| `MCP_CONFIRMATION` | `toothwallet`. The alternative is `agent`, see [MCP_SPEC.md](MCP_SPEC.md#6-who-confirms) | MCP |
| `API_HOST` | `127.0.0.1` | API |
| `API_PORT` | `3000` | API |
| `ALLOWED_HOSTS` | `localhost:3000,127.0.0.1:3000,localhost:5173` | API |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173` | API |

Configuration is validated with Zod at startup, and an invalid value stops the process with a clear message. Both processes load `.env` from the repository root, whatever directory they are started from, so the MCP server needs no variables in the host's configuration. Variables that are already set take precedence.

## 14. Operations

**Startup.** `pnpm dev` starts the API, the web app and a task that waits for MongoDB and creates the indexes. The API and MCP server do not create indexes themselves, so that a second process never changes the database unexpectedly.

**Backup.** `apps/api/src/backup` writes a folder with `backup.json`, one text file per collection and the uploaded files.

- All collections are read in one snapshot transaction, so records that belong together match.
- Records are MongoDB Extended JSON, which keeps `Decimal128`, dates and IDs exactly. `mongodump` would do the same for records, but not for files, and would need its own installation when MongoDB is not in Docker.
- `backup.json` is written last. Without it, a backup is incomplete and is refused.
- Restoring checks the backup first, then replaces the records in one transaction. If it fails, the old records stay.

**CI.** `.github/workflows/lint.yml` runs `pnpm lint`. Everything else is checked locally with `pnpm check`. See [DEPLOYMENT.md](DEPLOYMENT.md#3-ci).

**Hosting.** Not implemented. The intended form keeps the modular monolith: static web app, one API process, MongoDB Atlas, and object storage behind the existing `FileStorage` port. The MCP server stays local.

## 15. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| The server cannot prove a human confirmed an AI write | An over-eager agent could save by itself | The server asks the user through the app and refuses if the app cannot; immutable preview; no AI edits or deletes. See ADR 0004 |
| MCP hosts send dental data to their AI provider | Privacy | Clear warning in the setup guide; tools return only what was asked; no file contents |
| FDI and US Universal numbers overlap (14 is a different tooth in each) | Wrong tooth recorded | Always show the tooth name (TTH-4) |
| Data exists only on one computer | Permanent loss | `pnpm backup` saves the database **and** the files; restoring is tested. Making backups remains up to the user |
| Stored notes could contain text aimed at an AI agent | Agent misled | Notes are marked as user data in tool output; writes still need confirmation |
| Recent major versions (NestJS 12, MCP SDK 2, TypeScript) | Setup time | Phase 0 and 1 prove the whole chain before features are built |
| PDF fonts miss some scripts | Unreadable names | Bundle Noto Sans (Latin, Cyrillic, Greek). Other scripts, such as Chinese, Japanese and Arabic, and emoji print as empty boxes: a known limit |
| PWA installation needs a secure context | Cannot install on a phone over the local network | Install on the same computer; phone use waits for a hosted version |
| Replica set needed for transactions | First-run friction | Docker Compose initializes it; the health check reports a clear error |
