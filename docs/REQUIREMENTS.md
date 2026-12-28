# Toothwallet: Requirements

Each requirement has an ID used in the [roadmap](ROADMAP.md) and in test names. "Must" is MVP scope. Items marked **(added)** were not in the original brief; the reason is given.

## 1. Functional requirements

### Visits (VIS)

| ID | Requirement |
|---|---|
| VIS-1 | The user must be able to create, view, edit and delete a visit. |
| VIS-2 | A visit must have a date. Every other field is optional, because old visits are often half remembered. |
| VIS-3 | A visit can reference one clinic. A new clinic can be created without leaving the visit form. |
| VIS-4 | A visit can record a dentist name and specialty. Previously used names are suggested. |
| VIS-5 | A visit can contain 0 to 30 treatments, each with a type, an optional description and any number of teeth, each once. |
| VIS-6 | A treatment with no teeth is treated as general (for example, a cleaning). |
| VIS-7 | A visit can have free-text notes. |
| VIS-8 | Visits can be filtered by date range, clinic, treatment type and tooth, newest first. With both a type and a tooth, both must apply to the same treatment. |
| VIS-9 | A visit page shows its clinic, treatments, linked expenses and documents. |
| VIS-10 | Visit dates in the future are rejected. Toothwallet is a history, not a booking tool. |

### Teeth (TTH)

| ID | Requirement |
|---|---|
| TTH-1 | Teeth use FDI numbers: 11–18, 21–28, 31–38 and 41–48 for permanent teeth, 51–55, 61–65, 71–75 and 81–85 for baby teeth (FAM-18). Anything else is rejected. |
| TTH-2 | The user can open a tooth and see every treatment that involved it, newest first. |
| TTH-3 | A tooth chart shows which teeth have recorded treatments. |
| TTH-4 | Wherever a tooth is chosen or confirmed, its name is shown with its number ("16, upper right first molar"). FDI and US Universal numbers overlap, so a number alone is ambiguous. **(added)** |

### Expenses (EXP)

| ID | Requirement |
|---|---|
| EXP-1 | The user must be able to create, view, edit and delete an expense. |
| EXP-2 | An expense must have a date, amount, ISO 4217 currency and category. |
| EXP-3 | An expense can be linked to one visit, or to none. A visit can have many expenses. |
| EXP-4 | Amounts are greater than zero and have no more decimals than the currency allows (JPY 0, EUR 2, KWD 3). |
| EXP-5 | Expenses can be filtered by date range, currency, category, clinic and whether they are linked to a visit. |
| EXP-6 | Statistics show totals by currency, by category and by month. |
| EXP-7 | Amounts in different currencies are never added, averaged or ranked together. |
| EXP-8 | Future expense dates are rejected. |
| EXP-9 | An expense without a visit can have its own clinic. An expense linked to a visit always uses that visit's clinic. |

### Clinics (CLN)

| ID | Requirement |
|---|---|
| CLN-1 | The user must be able to create, view and edit clinics with name (required), address, phone and notes. |
| CLN-2 | Each clinic shows its number of visits and its spending per currency, and links to its visits. |
| CLN-3 | A clinic can be deleted only if no visit or expense uses it. |
| CLN-4 | Duplicate names are allowed, since chains share names. |

### Attachments (ATT)

| ID | Requirement |
|---|---|
| ATT-1 | The user can upload PDF, JPEG, PNG and WebP files up to 20 MB each. |
| ATT-2 | Each file has a kind: X-ray, receipt, treatment plan, photo or other. |
| ATT-3 | A file can be linked to one visit or one expense, or kept unlinked. |
| ATT-4 | A file is accepted only if its name, the type claimed by the browser and its content agree. |
| ATT-5 | The user can preview, download, re-link and delete files. |
| ATT-6 | A Files view lists all files, including unlinked ones. **(added: files unlinked by a deletion must stay reachable)** |

### Overview (DSH)

| ID | Requirement |
|---|---|
| DSH-1 | Show total expenses per currency (all time). |
| DSH-2 | Show the number of visits and the number of clinics. |
| DSH-3 | Show recent activity: the 8 newest entries, made up of visits (with the totals of their linked expenses) and expenses that have no visit. |
| DSH-4 | Show a monthly spending chart for the last 12 months, one currency at a time, with a currency selector. Months without spending show as zero. |
| DSH-5 | Show a helpful empty state when there is no data. |

### PDF export (PDF)

| ID | Requirement |
|---|---|
| PDF-1 | Export the dental history as a PDF, optionally limited to a date range. |
| PDF-2 | The PDF contains the export date, visits in date order with clinic, dentist, treatments and teeth, a per-tooth index, and clinic contact details. |
| PDF-3 | Expenses (included by default) and notes (left out by default) can each be included or left out. Expenses are grouped by currency, each with its own total. |
| PDF-4 | The user can type a name to print on the document. It is not stored. |
| PDF-5 | Documents are listed by name and are not embedded. |

### MCP (MCP)

| ID | Requirement |
|---|---|
| MCP-1 | A local MCP server exposes Toothwallet over STDIO. |
| MCP-2 | Agents can retrieve dental history, expenses, expense summaries, tooth history and clinics. |
| MCP-3 | Agents can prepare a visit (with its expenses and, if needed, a new clinic), a single expense or a clinic. Preparing changes no dental or expense records. |
| MCP-4 | A prepared record is saved only by a separate confirm call and after the user agreed. By default Toothwallet asks the user itself and does not trust the agent's word. |
| MCP-5 | What is saved is exactly what was previewed. |
| MCP-6 | Repeating a confirmation never creates a duplicate. |
| MCP-7 | Prepared records expire after 1 hour. |
| MCP-10 | Every agent write operation is logged with its action, record type, record ID and outcome, and without record contents. |
| MCP-8 | Agents cannot edit or delete records and cannot read file contents. |
| MCP-9 | Speech recognition is the agent's job. Toothwallet accepts structured input only. |

### Settings (SET)

| ID | Requirement |
|---|---|
| SET-1 | The user can choose a preferred display currency. It is listed first and used as the default for new expenses and the chart. It never changes or converts stored expenses. |
| SET-2 | The user can choose a date format. |
| SET-3 | The user can choose a light or dark theme, or follow the device. |
| SET-4 | Settings gives access to the PDF export and information about Toothwallet. |
| SET-5 | SET-1 to SET-3 are stored in the browser. They contain no dental data. |
| SET-6 | The user can choose English or Ukrainian, also before signing in. Like SET-1 to SET-3, it is stored in the browser and changes no records. |

### Deletion behaviour (DEL)

| ID | Requirement |
|---|---|
| DEL-1 | Deleting a visit keeps its expenses and files and removes the link. The expenses keep the visit's clinic. The confirmation dialog says so. |
| DEL-2 | Deleting an expense keeps its files and removes the link. |
| DEL-3 | Deleting is permanent. There is no trash in the MVP. |

## 2. Business rules

| ID | Rule |
|---|---|
| BR-1 | Amounts travel as decimal strings, are stored as `Decimal128` and summed by MongoDB. Never as a JavaScript `number`. |
| BR-2 | Each expense carries its own currency. Every aggregate is keyed by currency. |
| BR-3 | Visit and expense dates are calendar dates (`YYYY-MM-DD`) without time or time zone. |
| BR-4 | "Future" means later than today's UTC date plus one day, so users ahead of UTC are never blocked. The earliest accepted date is 1900-01-01. |
| BR-5 | Every record belongs to a family, and every query filters by family. |
| BR-6 | A visit's cost is the sum of its linked expenses, per currency. Treatments have no price field, so there is one source of truth. |
| BR-7 | Expenses are not split between teeth or treatments. Tooth history does not claim a cost per tooth. |

## 3. Non-functional requirements

| ID | Requirement | How it is checked |
|---|---|---|
| NFR-1 | Clean architecture: `domain` and `application` import no NestJS, Mongoose or MCP code | Lint rule in CI |
| NFR-2 | Type safety: TypeScript `strict`, no unexplained `any` | Lint in CI, type check in `pnpm check` |
| NFR-3 | All external input is validated with shared Zod schemas | API and MCP tests |
| NFR-4 | Errors have one format and stable codes in REST and MCP | Contract tests |
| NFR-5 | Structured JSON logs with a request ID, without notes, amounts, names or file names | Logger test and review |
| NFR-6 | Automated tests at unit, integration and end-to-end level | `pnpm check` |
| NFR-7 | Usable from 360 px width upwards | Playwright at 360 and 1280 px |
| NFR-8 | WCAG 2.2 AA for forms, contrast and keyboard use, including the tooth chart | Automated axe checks plus a manual keyboard pass |
| NFR-9 | List and dashboard endpoints respond in under 300 ms with 1,000 visits and 3,000 expenses locally | Seed script and timing check |
| NFR-10 | No paid services are required | Docker, Node.js and local disk only |
| NFR-11 | Adding a language requires no change to business logic or stored data | Enum values and error codes are language-neutral |
| NFR-12 | Everything listens on the loopback interface only | Startup test |

## 4. Assumptions

- One person uses one installation on one computer.
- The computer's own account and disk encryption protect the data at rest.
- The user is responsible for backups; the README will document how to make one.
- An MCP host sends whatever it reads to its AI provider. The setup guide must say this clearly.

## 5. Family management

All of these are built. Where sections 1 to 4 differ, this section applies.

| ID | Requirement |
|---|---|
| FAM-1 | Only the family owner can sign in. Members have no account, login, Google identity or session. |
| FAM-2 | A user owns exactly one family, and a family has exactly one owner. |
| FAM-3 | The first sign-in creates the family and the owner's profile with the relationship `self`. Repeating it creates nothing twice. |
| FAM-4 | The owner can add members with a first name and a relationship: spouse, child or other. Last name and date of birth are optional. |
| FAM-5 | The owner can edit the family name and all profiles. The relationship of the own profile cannot change. |
| FAM-6 | Removing a member archives it. Its records stay and count in all totals. |
| FAM-7 | The owner's profile cannot be archived. |
| FAM-8 | Archived members are not in normal lists and cannot get new records. Their existing records can be read, corrected and deleted. |
| FAM-9 | An archived member can be restored. **(added: otherwise a wrong click could not be undone)** |
| FAM-10 | Every visit, expense and file belongs to one member. Clinics belong to the family. |
| FAM-11 | An expense or file that is linked has the member of what it is linked to. |
| FAM-12 | Visits, expenses and files can be shown for the family or for one member. |
| FAM-13 | The tooth chart, tooth history and export always show exactly one member. |
| FAM-14 | The overview shows the totals of the family, of each member and of the current year, always per currency, and recent activity. It can be limited to a member and a period. |
| FAM-15 | Records of another family cannot be read, changed or detected. |
| FAM-16 | Agents can list members and must say who an entry is for. If it is not clear and there are several active members, it is reported as missing. The question to the user names the person. **(added: the prompts do not mention agents)** |
| FAM-17 | Existing records are kept and assigned to the owner's profile. |
| FAM-18 | The 20 primary teeth in FDI notation (51–55, 61–65, 71–75, 81–85) can be recorded for every member, next to the permanent ones. |

**Not included:** several managers, transferring a family, accounts for members, permissions, appointments, pictures of members.

### Acceptance criteria

| # | Given | When | Then | Covers |
|---|---|---|---|---|
| 1 | A new Google account | It signs in | A user, a family and one `self` profile exist | FAM-1 to 3 |
| 2 | The same account | It signs in twice at the same time | Still one of each | FAM-3 |
| 3 | A user without a family, after an interrupted first attempt | They sign in | The missing parts are added | FAM-3 |
| 4 | The owner | Adds a spouse, a child without date of birth and another person | All are listed, the owner first | FAM-4 |
| 5 | A member without first name, with the relationship `self` or with a future date of birth | Is submitted | It is refused, and the field is named | FAM-4 |
| 6 | A child with 2 visits | Is archived | The child disappears from the list, the visits stay, and the family total does not change | FAM-6, 8 |
| 7 | The own profile | Is archived | Refused with `OWNER_NOT_ARCHIVABLE` | FAM-7 |
| 8 | An archived member | A visit is added | Refused with `MEMBER_ARCHIVED` | FAM-8 |
| 9 | An archived member | Is restored | Listed again with all records | FAM-9 |
| 10 | Families A and B | A uses an ID of B in every endpoint | The answer is the same as for an unknown ID, and nothing of B changes | FAM-15 |
| 11 | Any endpoint | Is called with a `familyId` in the body or query | Refused | FAM-15 |
| 12 | No access token | Any endpoint except health and sign-in is called | 401 | FAM-1 |
| 13 | A visit with an expense and a file | Its member is changed | All three have the new member | FAM-11 |
| 14 | Two members treated at tooth 16 | The tooth history of one is opened | It shows only that person's treatments | FAM-13 |
| 15 | Expenses in EUR and JPY for two members, one archived | The overview is opened | One exact total per member and currency; their sum equals the family total per currency | FAM-14 |
| 16 | A family with several members | An agent prepares "a crown yesterday" | The member is reported as missing and nothing is guessed | FAM-16 |
| 17 | A database from before this change | It is migrated | All records belong to the owner's profile, and every total is unchanged | FAM-17 |
| 18 | A child | A filling at tooth 55 is saved | It appears in the chart and the tooth history with its name | FAM-18 |
