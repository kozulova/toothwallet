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
├── .github/                 Lint and test workflows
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
| `UserService` | Finds or creates the user of a verified Google identity. Built only by `apps/api`, so the MCP server cannot reach it |
| `SessionService` | Starts, refreshes and ends sessions. Also only in `apps/api` |
| `HealthService` | Availability |
| `DraftService` | Prepare, confirm and cancel records of AI agents |

**Services depend on repositories, not on each other.** Records refer to each other in both directions (deleting a visit changes expenses, showing an expense needs its visit), so services that called each other would soon form cycles. Repositories are the shared layer instead. `DraftService` is the one exception: it calls the `check` and `create` methods of other services, so that AI-created records follow the same rules.

`RecordViews` turns records into responses and adds data from related records. It loads related records in batches, so a page of visits costs a fixed number of queries. Fields are listed one by one, so internal ones such as `ownerId` and `storageKey` cannot reach a response.

### Service shape

```ts
interface RequestContext {
  familyId: string;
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

`ClinicRepository`, `VisitRepository`, `ExpenseRepository`, `AttachmentRepository`, `AgentDraftRepository`, `AgentAuditLogRepository`, `UserRepository`, `SessionRepository`, `DatabaseProbe`, `FileStorage`, `UnitOfWork`, `Clock`.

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

**Google sign-in:** ID token → `POST /api/v1/auth/google` → `GoogleVerifier` checks it with Google's public keys → `UserService.signIn` → user. `GoogleVerifier` in `apps/api/src/auth` is the only code that knows Google. The error messages of Google's library contain the whole token, so only a fixed reason is logged. `TokenService` signs and checks the JWTs. Tokens, sessions and the protection against other websites are explained in [AUTHENTICATION.md](AUTHENTICATION.md).

**AI write:** two phases, described in [MCP_SPEC.md](MCP_SPEC.md) and [ADR 0004](DECISIONS/0004-two-phase-ai-writes.md). Confirming calls the same `ClinicService`, `VisitService` and `ExpenseService` methods as the web app, inside one transaction.

**Transactions.** `UnitOfWork.run(fn)` wraps a MongoDB transaction. It is used in two places: preparing, confirming and cancelling drafts, and deleting a visit or expense together with the links to it. Mongoose's `transactionAsyncLocalStorage` option carries the session, so repositories need no session argument. Operations inside a transaction run one after another, never with `Promise.all`.

## 6. Key design decisions

These decisions have ADRs:

| ADR | Decision |
|---|---|
| [0001](DECISIONS/0001-mongodb-and-mongoose.md) | MongoDB and Mongoose, run as a single-node replica set |
| [0002](DECISIONS/0002-modular-monolith.md) | Modular monolith with framework-free business logic |
| [0003](DECISIONS/0003-mcp-server-architecture.md) | MCP as a separate process that reuses the application services |
| [0004](DECISIONS/0004-two-phase-ai-writes.md) | Prepare and commit for every AI write |
| [0005](DECISIONS/0005-local-single-user-mode.md) | Local single-user mode with an owner on every record |
| [0006](DECISIONS/0006-google-sign-in.md) | Google sign-in with application sessions |
| [0007](DECISIONS/0007-family-management.md) | One user manages one family (in progress) |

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
- Key: `<familyId>/<random UUID>`, below `ATTACHMENTS_DIR`. The user's file name is metadata only and never part of a path. The folder has mode `700` and files `600`.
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

### Whose records

Every record has a `familyId`, it is at the front of every index, and every repository method requires it. `RequestContext` carries it into every service call. The API finds it through the signed-in user, the MCP server in `LOCAL_OWNER_ID`. See [section 14](#14-family-management).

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
  | `hooks`, `lib` | Shared hooks; API client, session, formatting, settings, form validation |
  | `testing` | Mock data and a fake API for tests |

- Forms validate with the API's own Zod schemas through `schemaResolver`, so no rule is written twice. Form errors are codes that are translated where they are shown.
- After any change, all loaded data is fetched again. Records appear in many places, and the data is local and small.
- Server data lives in TanStack Query, form state in React Hook Form, filters in the URL. There is no global state library. Who is signed in is kept in memory by `lib/session.ts`, see [AUTHENTICATION.md](AUTHENTICATION.md#in-the-web-app). Preferred currency, date format and theme are kept in `localStorage`, with defaults if it is unavailable.
- The web app never adds or compares money. Totals come from the API.
- UI text goes through `react-i18next`, in English (`apps/web/src/i18n/en.json`) and Ukrainian (`uk.json`). A test compares the two files. Dates, amounts and names of teeth follow the language through `lib/format.ts`. The PDF has its own texts in `apps/api/src/exports/pdf-text.ts`. The MCP server speaks English, and the agent translates.
- **Adding a language:** `LANGUAGES` in `packages/domain/src/language.ts`; the compiler and tests then name most of what is missing: the texts of the app and of the PDF, tooth names, and the currency of the example on the landing page.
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

Signing in protects the records, and staying unreachable protects the rest: nothing is encrypted, and there is no HTTPS. A web page in the same browser can still try to call `localhost`, which is why loopback alone is not enough.

| Measure | Protects against |
|---|---|
| Every endpoint needs an access token, unless it is marked `@Public()` | Other programs and accounts on this computer that call the API |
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
| Web | Vitest, Testing Library, a fake API | Signing in, expired tokens, forms, uploads, states and the tooth chart |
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

For signing in. The API does not start without the first three:

| Variable | Default |
|---|---|
| `GOOGLE_CLIENT_ID` | None, required |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | None, required, 32 bytes or more, different |
| `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL` | `15m`, `7d` |
| `LOCAL_OWNER_EMAIL` | Empty. The first sign-in with this address gets the family with the ID `LOCAL_OWNER_ID` |
| `NODE_ENV` | `production`; `.env.example` sets `development` |

Commands use a smaller set (`storageEnvSchema`), so a backup needs no secrets.

Configuration is validated with Zod at startup, and an invalid value stops the process with a clear message. Both processes load `.env` from the repository root, whatever directory they are started from, so the MCP server needs no variables in the host's configuration. Variables that are already set take precedence.

## 14. Family management

Requires sign-in ([ADR 0006](DECISIONS/0006-google-sign-in.md)). Reasons and alternatives: [ADR 0007](DECISIONS/0007-family-management.md).

One signed-in user manages the dental records of a whole family. Family members are profiles, not users: they have no account, no login and no session.

### Domain model

```mermaid
flowchart LR
    G["Google identity"] --> U["User<br/>signs in"]
    U -->|"owns exactly one"| F["Family<br/>owns all data"]
    F -->|"has exactly one"| S["FamilyMember<br/>self"]
    F -->|"has any number of"| M["FamilyMember<br/>spouse, child, other"]
    S --> R["Visits, expenses, files"]
    M --> R
    F --> C["Clinics<br/>shared by the family"]
```

| Term | Meaning |
|---|---|
| **User** | The person who signs in with Google. The family owner |
| **Family** | The boundary of all data. Every record belongs to exactly one family |
| **FamilyMember** | The person a visit, expense or file is about. The owner has one too, with the relationship `self` |

### What belongs to whom

| Data | Family | Member | Reason |
|---|---|---|---|
| Visit, with its treatments | Yes | Yes | Somebody was treated |
| Expense | Yes | Yes | An expense linked to a visit always has the visit's member |
| File | Yes | Yes | A linked file always has the member of its visit or expense |
| Tooth chart and tooth history | Yes | **Always one member** | Teeth of different people must never be mixed |
| Export | Yes | **Always one member** | A dental history describes one person |
| Clinic, dentist suggestions | Yes | No | Families often share a dentist |
| Draft and log of an agent | Yes | In the draft | |

There is no separate record for a treatment: it is part of a visit. Appointments do not exist in Toothwallet, which records only what has happened.

### Authorization

```mermaid
sequenceDiagram
    participant W as Web app
    participant A as AccessTokenGuard
    participant F as FamilyService
    participant S as VisitService
    participant M as MongoDB

    W->>A: POST /visits, Bearer token, familyMemberId
    A->>A: Check the token, read the user ID
    A->>F: Family of this user
    F->>M: families.findOne({ ownerUserId })
    A->>S: context { familyId, source }, input
    S->>M: Active member with this ID in this family
    alt Not in this family, or unknown
        S-->>W: 422 REFERENCE_NOT_FOUND
    else Archived
        S-->>W: 409 MEMBER_ARCHIVED
    else Valid
        S->>M: Save with familyId and familyMemberId
        S-->>W: 201
    end
```

| # | Rule | Where |
|---|---|---|
| A1 | Every endpoint needs a valid access token, except health and sign-in | Global guard in `apps/api` |
| A2 | The family is found through the user ID of the token, never through anything the client sends. A `familyId` in a body or a filter is refused as an unknown field | Guard, `shared` schemas |
| A3 | `RequestContext` carries `familyId`. Every repository method requires it and puts it into every query | `application`, `database` |
| A4 | A member ID from the client is a choice, not a proof. `decideMember` checks it in one place, used for visits, expenses and files, and by the drafts of agents | `application/support/rules.ts` |
| A5 | Another family's record looks like one that does not exist: 404 in an address, `REFERENCE_NOT_FOUND` in a body, no results in a filter | Follows from A3 |
| A6 | Archived members cannot get new records. Their existing records can be read, corrected and deleted | `decideMember` |
| A7 | The profile with the relationship `self` cannot be archived, and its relationship cannot change | `FamilyMemberService` |

`decideMember` also applies the rule that a linked expense or file has the member of what it is linked to. It stands next to `requireReference`, which checks clinics and visits. There is no second authorization layer to keep in step.

### Creating the family

It happens during sign-in, in the same transaction as the user: user, family and `self` profile are saved together or not at all. Every sign-in checks again and adds what is missing. The names come from Google the first time; later sign-ins do not overwrite what the owner has edited. Unique indexes on `families.ownerUserId` and on the `self` profile make simultaneous attempts harmless: one succeeds, the other reads its result.

`FamilyService` is built only by `apps/api`, like `UserService`. `AccessTokenGuard` finds the family for each request. A test compares every answer about another family's member with the answer about an unknown one.

### New parts

| Package | Part |
|---|---|
| `domain` | `Family`, `FamilyMember`, relationships |
| `application` | `FamilyService`, `FamilyMemberService`, `decideMember` |
| `database` | Two schemas and repositories, one migration |
| `apps/api` | `FamiliesModule` with both controllers |
| `apps/web` | `features/family`, a member filter in the lists, a member field in the forms |
| `apps/mcp` | `list_family_members`; a member in the read and prepare tools |

### Risks

| Risk | Mitigation |
|---|---|
| A record is saved for the wrong person | The member is always visible in forms, lists and the confirmation of an AI entry. With more than one active member, there is no silent default |
| Health data of children and a spouse reaches an AI provider through MCP | The privacy notice says so. Limiting an agent to certain members is not part of the MVP |
| A profile is archived by mistake | It can be restored |
| A baby tooth is confused with a permanent one, such as 54 and 16, both a "first molar" | Names of baby teeth always contain "baby" |

## 15. Operations

**Startup.** `pnpm dev` starts the API, the web app and a task that waits for MongoDB and creates the indexes. The API and MCP server do not create indexes themselves, so that a second process never changes the database unexpectedly.

**Backup.** `apps/api/src/backup` writes a folder with `backup.json`, one text file per collection and the uploaded files.

- Users are included, sessions are not: restoring one could sign someone in again who had signed out. Restoring ends all sessions.
- All collections are read in one snapshot transaction, so records that belong together match.
- Records are MongoDB Extended JSON, which keeps `Decimal128`, dates and IDs exactly. `mongodump` would do the same for records, but not for files, and would need its own installation when MongoDB is not in Docker.
- `backup.json` is written last. Without it, a backup is incomplete and is refused.
- Restoring checks the backup first, then replaces the records in one transaction. If it fails, the old records stay.

**CI.** `.github/workflows/lint.yml` runs `pnpm lint`, and `test.yml` runs `pnpm test`. Everything else is checked locally with `pnpm check`. See [DEPLOYMENT.md](DEPLOYMENT.md#3-ci).

**Hosting.** Not implemented. The intended form keeps the modular monolith: static web app, one API process, MongoDB Atlas, and object storage behind the existing `FileStorage` port. The MCP server stays local.

## 16. Risks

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
