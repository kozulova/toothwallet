# Toothwallet: Quality Report

Review of the complete application, version 0.1.0, on 23 December 2026.

**Toothwallet is a learning MVP. It is not production-ready and is not a medical records platform.** It has no login, does not encrypt anything, has no automatic backup, and has not been used with a real AI application yet.

**How independent is this review?** Not fully. The same AI assistant wrote the code and reviewed it. To reduce the bias, the review relied on tools, on a separate calculation of all totals, and on unusual input sent to the running servers. A person who did not write the code should still look at it.

**Update after this review:** the project is now in a Git repository. A lint workflow, backup and restore were added; see [DEPLOYMENT.md](DEPLOYMENT.md). This settles 8.2. For 8.1, the owner chose to run only lint on GitHub; tests are run locally with `pnpm check`. The rest describes the state on the day of the review. Signing in with Google was added later and settles 8.3, see [AUTHENTICATION.md](AUTHENTICATION.md) and the [security review](SECURITY_REVIEW.md). The rest of this report describes the state on the day of the review.

## 1. Result

- The features of the MVP work, and all automated checks pass.
- The review found 11 problems. All were fixed (section 4).
- No wrong total was found, and no place where amounts in different currencies are added.
- The largest gaps are outside the code: no Git repository, no CI, no tested backup, no test with a real AI application.

## 2. Implemented features

| Area | What works | Checked by |
|---|---|---|
| Visits | Create, read, update, delete; several treatments; teeth on a chart; clinic; dentist; filters | API and web tests, browser |
| Expenses | Create, read, update, delete; 157 currencies, never converted or mixed; filters; summaries by category and month | API tests, separate calculation, browser |
| Clinics | Create, read, update, delete; visits and spending per clinic; deletion is refused while a clinic is in use | API and web tests, browser |
| Files | Upload, preview, download, link, delete; the content is checked, not only the name | API and web tests, browser |
| Teeth | FDI chart and history per tooth | Tests, browser |
| Export | PDF and JSON, optional period, expenses and notes; one table and total per currency | Tests that read the PDF, separate calculation |
| Overview and settings | Counts, totals, recent activity, 12-month chart; currency, date format, theme | Tests, browser |
| MCP | 14 tools: read, prepare, confirm, cancel; 9 example conversations | Tests against the real server process |

## 3. Test results

`pnpm check` runs everything below. Result on a fresh copy, with Node.js 26 and MongoDB 8.3 on Linux:

| Check | Result |
|---|---|
| ESLint, including the rules for package boundaries, and Prettier | Passed |
| TypeScript, `strict`, including tests | Passed |
| Unit tests: `domain`, `shared`, `application`, `config` | 145 passed |
| Database tests: schemas, and repositories with a real MongoDB | 87 passed |
| API tests over HTTP with a real MongoDB | 38 passed |
| PDF and file storage tests | 15 passed |
| MCP tests, half of them against the real server over STDIO | 56 passed |
| Frontend tests | 44 passed |
| Production builds | Passed |
| **All tests** | **385 passed, 0 failed** |

Checks made once for this review. They are not part of the repository:

| Check | Result |
|---|---|
| 600 random expenses in 7 currencies, all totals calculated again in Python with exact decimals and compared with the API, the dashboard, each clinic, each visit, the export and the PDF | All equal |
| About 70 requests with unusual input (wrong dates, amounts, teeth, operators, huge pages) | One server error and one unhelpful message, both fixed |
| 17 browser journeys through visits, expenses, clinics, teeth, files and export | Passed |
| Accessibility (axe, WCAG 2.2 AA and best practices) on 20 addresses at 320, 768 and 1280 px, and in dark colors at 1280 px | One finding, fixed |
| Horizontal scrolling at 320 px | None |
| 3,000 visits and 6,000 expenses | Lists 5 to 25 ms, dashboard 130 ms, summary 253 ms, export 1.7 s. No query reads a whole collection without an index |
| Known vulnerabilities in dependencies (`pnpm audit`) | None |

**About coverage.** No percentage is given. The tests use the built packages and start the MCP server as its own process, and a coverage tool does not see that. A number would look precise and be wrong.

## 4. Fixed in this review

| # | Problem | Effect | Fix |
|---|---|---|---|
| 1 | The dashboard took the month from UTC | For some hours around the end of a month, the chart ended in the wrong month. In Auckland, a payment made on the morning of 1 January was missing | The month comes from the clock of the computer |
| 2 | The chart marked the current month in UTC | The wrong bar was highlighted in the same hours | Same |
| 3 | If clinics or visits could not be loaded, the choice said "Nothing found" and offered to create one, and a saved clinic looked like "No clinic" | Could lead to duplicate clinics, or to believing that data was lost | It says that loading failed, offers "Try again", and keeps the saved name |
| 4 | A null character in a search | Error 500 instead of an empty result | It is escaped |
| 5 | The database counted an emoji as two characters, the API as one | Long text with emoji passed the first check and failed in the second with an unhelpful message | Both count the same way |
| 6 | "abc" as an amount was answered with advice about thousands separators | Confusing | Its own message |
| 7 | The page of a deleted visit had no main heading | Screen readers did not announce it | Heading added |
| 8 | The search field inside a choice took its name from an empty label | Some screen readers may not name it | Named correctly |
| 9 | Three indexes did not match the order of their query | MongoDB sorted in memory | Indexes extended. **Run `pnpm db:indexes` once** |
| 10 | An export with a period did not say that payments for visits outside the period are missing | The total could be misunderstood | The PDF says so |
| 11 | The rule for similar clinic names existed twice and differed: only one ignored accents. "Today on this computer" existed in four places | The web app and agents could disagree | One function each, in `domain` |

An unused dependency (`@nestjs/testing`) and unused exports were removed. Problems 1, 3 to 7, 10 and 11 have new or extended tests.

## 5. What the review looked at

**Structure.** The dependency direction holds: `domain`, then `shared`, `application`, `database`, then the apps. ESLint enforces it. The API and the MCP server call the same services, so no rule exists twice between them. Neither reaches MongoDB directly.

**Data correctness**

| Topic | Finding |
|---|---|
| Money | Decimal strings in code, `Decimal128` in MongoDB, sums made by MongoDB. An amount becomes a JavaScript number in one place only: the height of a bar in the chart |
| Currencies | Every total belongs to one currency. No code path adds two |
| Teeth | 32 permanent FDI teeth. US numbers such as 1 or 32, and primary teeth such as 55, are refused |
| Dates | Calendar dates are text, so they cannot move with a time zone. Problems 1 and 2 were about "now", not about stored dates |
| Duplication | A file or expense stores the ID of its visit, not a copy. The clinic of a linked expense comes from the visit. The one intended copy: when a visit is deleted, its expenses take over its clinic |

**MCP.** Wrong, missing and unclear input is answered with a code and an instruction to ask the user, and nothing is guessed. A repeated or simultaneous confirmation saves once. A draft expires after one hour. An agent's claim that the user agreed is not enough by default.

**Abstractions.** Repository interfaces with a single implementation can look unnecessary. They are what keeps `application` free of MongoDB, so they stay. Nothing else stood out as unnecessary.

## 6. Known bugs

No open bug with wrong data is known. These limits can be noticed:

- **Dates up to a day or two ahead** are accepted by the API and MCP, because the server allows for time zones. The web form refuses them.
- **Only the first 100 clinics and the newest 100 visits** can be chosen in a form.
- **Deleting a clinic** at the same moment as adding a visit to it could leave a visit with an unknown clinic. Two windows are needed for that.
- **Two windows editing the same record:** the last save wins, without a warning.
- **PDF text** in scripts that Noto Sans does not contain, such as Chinese, Japanese or Arabic, and emoji appear as empty boxes.

## 7. Technical debt

| Item | Why it matters | Effort |
|---|---|---|
| Browser journeys are not in the repository | The next change could break one unnoticed | Medium |
| Labels such as "Root canal" exist in the PDF code and in `en.json` | Settled when Ukrainian was added: both have two languages, checked by tests | Small |
| Spending per clinic reads all expenses, and the export pages through them with a growing offset | Noticeable only with tens of thousands of records | Small |
| Opening a visit makes 11 small queries, some repeated | Harmless locally at 22 ms, not with a remote database | Small |
| The log of agent actions is never cleaned up | Grows slowly. It contains no dental data | Small |
| Photos are shown in full size as thumbnails | Slow with many large files | Medium |
| `agentConnectionId` is always empty | Reserved for remote agents. Remove it if they are dropped | Small |
| TypeScript stays at 6.0 | `typescript-eslint` does not support 7 yet | Wait |

## 8. Architectural concerns

Nothing here was changed. Each one is a decision for the project owner.

### 8.1 No version control and no CI

**Problem.** The project folder is not a Git repository. A mistake cannot be undone, and nothing runs the checks automatically.

| Option | Trade-off |
|---|---|
| Git on this computer only | Simple, but no copy elsewhere and no CI |
| **Private GitHub repository with a workflow that runs `pnpm check`** | Needs an account. `data/` and `.env` are already ignored |

**Recommendation:** the second, before any further feature.

### 8.2 Records and files live in two places

**Problem.** Records are in MongoDB, files in a folder. A backup of only one of them is broken, and there is no command that makes one.

| Option | Trade-off |
|---|---|
| Only document the manual steps | No code, but easily forgotten |
| **`pnpm backup` and `pnpm restore` for both, with a restore test** | Some work. The archive contains health data, so its place matters |
| Files inside MongoDB (GridFS) | One backup, but a larger database and a change of [the storage design](ARCHITECTURE.md) |

**Recommendation:** the second. Do not rely on Toothwallet as the only copy of anything until it exists.

### 8.3 No login

**Problem.** Every program that runs under any account on this computer can read the data through the API. The server listens on this computer only and refuses requests from other websites, but that does not replace a login. See [ADR 0005](DECISIONS/0005-local-single-user-mode.md).

| Option | Trade-off |
|---|---|
| **Stay local, and never open it to a network** | Fits one person on their own computer |
| Add accounts | Needed for hosting. Affects every layer, although all records already have an owner |

**Recommendation:** the first for the MVP. Add a login **before** any deployment that others can reach, not after.

### 8.4 Who confirms what an agent saves

**Problem.** By default Toothwallet asks the user through the AI application. An application that cannot show such questions cannot save. The alternative, `MCP_CONFIRMATION=agent`, trusts the agent and the application.

| Option | Trade-off |
|---|---|
| **Keep the safe default, and let the user change it** | Some applications need the setting first |
| Trust the agent by default | Works everywhere, but a model can save without asking |
| Confirm drafts in the web app | Works with every agent and is safe, but adds a page and a step |

**Recommendation:** keep the default. If the application you use cannot ask, the third option is the better next step than trusting the agent for good. See [ADR 0004](DECISIONS/0004-two-phase-ai-writes.md).

### 8.5 The last save wins

**Problem.** Two windows, or later two users, can overwrite each other's edits.

| Option | Trade-off |
|---|---|
| **Accept it for one user** | No work |
| Send `updatedAt` with every edit and refuse old versions | Small change in every form, and a new message to explain |

**Recommendation:** accept it now. The second becomes necessary with a second user.

## 9. Missing functionality

**Planned for the MVP, not built:** installation as an app (PWA), CI, end-to-end tests in the repository, a tested backup.

**Not checked:**

- Any real AI application, by voice or text. The conversations were replayed by a test client
- `docker compose up` and the whole setup on the owner's Mac
- Safari and Firefox. Only Chromium was used
- A real screen reader. Automated accessibility checks find only a part of all problems
- The tooth drawings, by a dental professional

**Left out on purpose:** login, several users, payments, appointments, diagnosis, currency conversion, primary teeth.

## 10. Recommended next steps

1. Run `pnpm install` and `pnpm db:indexes`, then put the project into a private Git repository.
2. Use it for a week with invented or copied records, on the Mac, in the browser you normally use.
3. Connect Claude as described in the [README](../README.md#mcp-server) and try the [example conversations](VOICE_AGENT_FLOW.md#3-example-conversations).
4. Add CI and the backup commands.
5. Move the most important browser journeys into the repository with Playwright.
6. Only then decide about deployment. If anyone else can reach it, a login comes first.
