# Toothwallet: Roadmap

Development goes in vertical slices: each phase ends with something usable and tested. No dates are given. **Done so far:** phases 0 to 6 with the voice workflow, except the checks with a real AI application (phases 1, 5 and 6), which need the user's own app. The whole application was then reviewed, see [QUALITY_REPORT.md](QUALITY_REPORT.md). Of phase 7, the lint workflow, backup and restore are done; the PWA and end-to-end tests are not. Requirement IDs refer to [REQUIREMENTS.md](REQUIREMENTS.md).

```mermaid
flowchart LR
    P0["0 Foundation"] --> P1["1 Clinics and visits"]
    P1 --> P2["2 Expenses and overview"]
    P2 --> P3["3 Attachments"]
    P3 --> P4["4 Teeth and PDF"]
    P4 --> P5["5 MCP read"]
    P5 --> P6["6 MCP write"]
    P6 --> P7["7 Release"]
```

## Phase 0: Foundation (done)

- pnpm workspace, TypeScript project references, ESLint with dependency rules, Prettier, Vitest
- Docker Compose with MongoDB as a replica set
- `domain`, `shared`, `application`, `database` and `config` packages with their first real content: errors, health report, `UnitOfWork`, MongoDB connection, environment validation
- API shell: configuration, logging, error format, Host and Origin checks, `/health`, Swagger
- Web shell: routing, layout, design tokens, translations, connection banner
- MCP skeleton with `get_status`, using the same `HealthService` as `/health`

**Done when:** a clean clone starts with the documented commands, a transaction test passes, and importing Mongoose into `apps/mcp` fails the lint.

## Phase 1: Clinics and visits

- `domain`: names of teeth. The rules, schemas and repositories for all records are **done**
- `RequestContext`, the `Clock` port and validation of request bodies
- Both record modules through every layer, with web pages
- shadcn/ui components, and settings for date format and theme
- `ToothChart` in `select` and `readonly` mode, since the visit form needs it
- Deletion of visits and clinics
- **Early MCP check:** `list_clinics` working over STDIO in a real host

The MCP check comes this early because sharing services between two applications is the central architectural bet. If it is awkward, it is cheap to fix now.

**Covers:** VIS-1 to VIS-8, VIS-10, CLN-1, CLN-3, CLN-4, SET-2, SET-3, SET-5, TTH-1, TTH-4, MCP-1, NFR-1 to NFR-5, NFR-12. VIS-9 is completed as phases 2 and 3 add expenses and files.

**Done when:** a visit with several treatments can be created, edited, filtered and deleted at 360 px width, and an agent can list clinics.

## Phase 2: Expenses and overview

- Expenses, filters, statistics, Overview page
- Clinic cards show visits and spending
- Preferred display currency
- Visit page shows linked expenses and totals
- Deleting a visit unlinks its expenses
- Seed script with realistic data in three currencies (**done**)

**Covers:** EXP-1 to EXP-9, CLN-2, SET-1, DSH-1 to DSH-5, NFR-9, the expense part of DEL-1.

**Done when:** totals for EUR, JPY and KWD match hand-calculated values exactly, and no response contains a combined total.

## Phase 3: Attachments

- Upload, preview, download, linking, Files view
- Deleting a visit or expense unlinks its files
- Cleanup script for unused files

**Covers:** ATT-1 to ATT-6, VIS-9, DEL-1 to DEL-3.

**Done when:** a renamed `.html` file is rejected, and deleting a visit leaves its X-ray in the Files view.

## Phase 4: Teeth and PDF

- Teeth tab with `ToothChart` in `overview` mode, and tooth history
- PDF export from Settings

**Covers:** TTH-2, TTH-3, PDF-1 to PDF-5, SET-4.

**Done when:** a tooth's history opens in one click, and an export with Cyrillic and accented names is readable.

## Phase 5: MCP read tools

- The remaining read tools, output schemas and error mapping
- Setup guide with the privacy notice

**Covers:** MCP-2, MCP-8, MCP-9.

**Done when:** a real agent answers the questions in [VOICE_AGENT_FLOW.md](VOICE_AGENT_FLOW.md#i-questions) correctly.

## Phase 6: MCP write tools

- `drafts` module, prepare, confirm and cancel tools
- Asking the user through MCP elicitation
- Audit log entries for agent operations
- Warnings, expiry, repeat and concurrency tests
- A marker in the web app for records created by an agent

**Covers:** MCP-3 to MCP-7, MCP-10.

**Done when:** all conversations in [VOICE_AGENT_FLOW.md](VOICE_AGENT_FLOW.md#3-example-conversations) work with a real host.

## Phase 7: Release

- GitHub Actions: lint only (**done**, not run on GitHub yet). Types, tests and builds are checked locally with `pnpm check`
- `pnpm backup` and `pnpm restore`, tested by restoring into a new database (**done**)
- Evaluation of hosting, see [DEPLOYMENT.md](DEPLOYMENT.md) (**done**; no deployment)
- PWA manifest, icons, app shell caching, "not connected" state
- Accessibility pass, end-to-end journeys
- README with setup, troubleshooting, backup and restore (**done**), and screenshots

**Covers:** NFR-6 to NFR-8, NFR-10, NFR-11.

**Done when:** the end-to-end tests pass, a backup has been restored successfully, and someone else can run the project from the README.

## Sign-in and family management

> **In progress.** Both parts are approved: [ADR 0006](DECISIONS/0006-google-sign-in.md) and [ADR 0007](DECISIONS/0007-family-management.md).

Family management needs a user, so the two are built in this order. Each step ends with `pnpm check` and a review.

| Step | Work | Prompt |
|---|---|---|
| 1 | Settings, users, sessions (**done**) | Auth 1 |
| 2 | Google sign-in on the server (**done**) | Auth 2 |
| 3 | Tokens, refresh, sign-out (**done**) | Auth 3 |
| 4 | Family and members on the server, created at sign-in, with isolation tests (**done**) | Family B and C |
| 5 | Sign-in in the web app; every endpoint protected (**done**) | Auth 4 |
| 6 | Family pages (**done**) | Family D |
| 7 | `familyId` and member on all records, migration, member field and filter, MCP (**done**) | Family E |
| 8 | Baby teeth: rules, names, tooth chart, export, MCP (**done**) | None, decided separately |
| 9 | Family overview (**done**) | Family F |
| 9a | Public landing page with sign-in (**done**) | Landing prompt |
| 11 | Ukrainian, with a language switch (**done**; to be read by a native speaker) | none |
| 10 | [Security review](SECURITY_REVIEW.md) of everything together (**done**) | Auth 5 |

Kubernetes (Auth 6) is not planned. The owner decided against it on 24 December 2026; Docker Compose stays.

**Covers:** FAM-1 to FAM-18.

## After the MVP

Ideas, not commitments. Each needs its own decision.

| Idea | Depends on |
|---|---|
| Data export and import (JSON) | none |
| Refunds and insurance reimbursements | Decision on net and gross totals |
| Currency conversion with stored rates | Rate source |
| Languages besides English and Ukrainian | none |
| Tooth surfaces, US numbering display | none |
| Remote MCP with OAuth | Authentication |
| Object storage for files (Cloudflare R2) | Hosting |
| Hosting, about $7 a month | Authentication. Steps in [DEPLOYMENT.md](DEPLOYMENT.md#5-what-must-be-built-before-a-deployment) |
| Accounts for family members, several managers | Family management |
| Appointments and reminders | A product decision, because Toothwallet records only the past |

Diagnosis, X-ray analysis, treatment recommendations and booking appointments with clinics are outside the product, not postponed.
