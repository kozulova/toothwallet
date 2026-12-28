# Toothwallet: REST API Specification

Base URL: `http://127.0.0.1:3000/api/v1`. Swagger UI: `/api/docs`. OpenAPI JSON: `/api/docs-json`.

The generated OpenAPI document is the reference for exact field definitions, since it comes from the same Zod schemas that validate requests (`packages/shared`). This document explains the behavior.

## Conventions

| Topic | Rule |
|---|---|
| Format | JSON in camelCase. File upload uses `multipart/form-data` |
| IDs | 24-character hex strings, returned as `id` |
| Dates | Calendar dates `YYYY-MM-DD`; timestamps in ISO 8601 UTC |
| Money | `amount` as a decimal string and `currency` as an ISO 4217 code. Numeric amounts are rejected |
| Missing values | `null`, not omitted |
| Updates | `PATCH`: omitted fields stay, `null` clears an optional field, arrays are replaced as a whole |
| Unknown fields | Rejected with `VALIDATION_ERROR` |
| Owner | Never accepted or returned. Taken from the request context |
| Authentication | None in the MVP. The server accepts loopback connections only |
| Request ID | Returned in `X-Request-Id` and in errors |
| Caching | `Cache-Control: no-store`, so dental data does not stay in the browser cache |
| Embedding | `Cross-Origin-Resource-Policy: same-origin`, so other websites cannot show a response |

**Lists** accept `page` (default 1) and `pageSize` (default 20, maximum 100) and return:

```json
{ "items": [], "page": 1, "pageSize": 20, "totalItems": 0 }
```

## Endpoints

| Method | Path | Service | Success |
|---|---|---|---|
| GET | `/health` | `HealthService.getHealth` | 200, or 503 if MongoDB is unavailable |
| GET | `/dashboard` | `DashboardService.get` | 200 |
| GET | `/clinics` | `ClinicService.list` | 200 |
| POST | `/clinics` | `ClinicService.create` | 201 |
| GET | `/clinics/:id` | `ClinicService.get` | 200 |
| PATCH | `/clinics/:id` | `ClinicService.update` | 200 |
| DELETE | `/clinics/:id` | `ClinicService.delete` | 204, or 409 if in use |
| GET | `/visits` | `VisitService.list` | 200 |
| POST | `/visits` | `VisitService.create` | 201 |
| GET | `/visits/:id` | `VisitService.get` | 200 |
| PATCH | `/visits/:id` | `VisitService.update` | 200 |
| DELETE | `/visits/:id` | `VisitService.delete` | 204 |
| GET | `/dentists` | `VisitService.suggestDentists` | 200 |
| GET | `/teeth` | `ToothService.overview` | 200 |
| GET | `/teeth/:toothNumber/history` | `ToothService.history` | 200 |
| GET | `/expenses` | `ExpenseService.list` | 200 |
| GET | `/expenses/summary` | `ExpenseService.summarize` | 200 |
| POST | `/expenses` | `ExpenseService.create` | 201 |
| GET | `/expenses/:id` | `ExpenseService.get` | 200 |
| PATCH | `/expenses/:id` | `ExpenseService.update` | 200 |
| DELETE | `/expenses/:id` | `ExpenseService.delete` | 204 |
| GET | `/attachments` | `AttachmentService.list` | 200 |
| GET | `/attachments/:id` | `AttachmentService.get` | 200 |
| PATCH | `/attachments/:id` | `AttachmentService.update` | 200 |
| POST | `/attachments` | `FileService.upload` | 201 |
| GET | `/attachments/:id/content` | `FileService.open` | 200 |
| DELETE | `/attachments/:id` | `FileService.delete` | 204 |
| GET | `/exports/dental-history` | `ExportService.dentalHistory` | 200 |

| POST | `/auth/google` | `UserService.signIn`, `SessionService.start` | 200 |
| POST | `/auth/refresh` | `SessionService.rotate` | 200 |
| POST | `/auth/logout` | `SessionService.revoke` | 204 |
| GET | `/auth/me` | `UserService.getActive` | 200 |

Drafts have no REST endpoints. They exist only for MCP.

## Signing in

Every endpoint needs `Authorization: Bearer <access token>`, except `GET /health` and the first three below. Without a valid token the answer is 401 `UNAUTHENTICATED`. The token also decides whose records are used, so no request names a family or owner. The lifecycle is explained in [AUTHENTICATION.md](AUTHENTICATION.md).

| Endpoint | Needs | Answer |
|---|---|---|
| `POST /auth/google` | `Origin`, ID token | Session, sets the cookie |
| `POST /auth/refresh` | `Origin`, cookie | Session, replaces the cookie |
| `POST /auth/logout` | `Origin`; the cookie, if there is one | 204, removes the cookie |
| `GET /auth/me` | `Authorization: Bearer <access token>` | The user |

`POST /auth/google` takes the ID token from Google Identity Services and nothing else:

```json
{ "idToken": "eyJhbGciOiJSUzI1NiIs..." }
```

A session, from `google` and `refresh`:

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "66f0c0a1b2c3d4e5f6a7b8c0",
    "email": "ann@example.com",
    "name": "Ann Novak",
    "avatarUrl": "https://lh3.googleusercontent.com/a/ann"
  }
}
```

The refresh token is never in the JSON, only in the cookie `toothwallet_refresh`.

- Google's `sub` decides who it is. The first time, a user is created. Later, changes to the name, address and picture are taken over.
- Fields such as `email` next to the token are refused, so details from the browser are never used.
- The three `POST` endpoints refuse a request **without** an `Origin` too, unlike all others. With curl, add `-H 'Origin: http://localhost:5173'`.
- Each address may call `google` 10 times and `refresh` 30 times a minute. `Retry-After` says when to try again.

| Situation | Answer |
|---|---|
| Any problem with the Google token, or a deactivated user | 401 `GOOGLE_SIGN_IN_FAILED`, always the same. The API log names the reason, without the token or the person |
| Another user has this email address | 409 `ACCOUNT_CONFLICT`. Accounts are never connected automatically |
| Google cannot be reached to load its public keys | 503 `GOOGLE_UNAVAILABLE` |
| Access or refresh token missing, wrong, expired or revoked, or a deactivated user | 401 `UNAUTHENTICATED`, always the same. `refresh` also removes the cookie |
| Another request refreshed the session within the last 10 seconds | 409 `REFRESH_CONFLICT`. The cookie stays. Try once more; the browser then sends the new one |

## Clinics

`GET /clinics?search=` matches part of the name, case-insensitively. Sorted by name.

```json
{
  "id": "66f0c0a1b2c3d4e5f6a7b8c9",
  "name": "SmileClinic",
  "address": "12 Main Street, Prague",
  "phone": "+420 555 010 010",
  "notes": null,
  "source": "web",
  "createdAt": "2026-12-22T10:00:00.000Z",
  "updatedAt": "2026-12-22T10:00:00.000Z",
  "visitCount": 4,
  "expenseCount": 5,
  "totalsByCurrency": [{ "currency": "EUR", "total": "1250.00", "count": 5 }]
}
```

Expenses count for a clinic when they are linked to it directly or through a visit.

Create and update accept `name`, `address`, `phone` and `notes`.

**Deleting.** A clinic that is used by a visit or an expense is never deleted, because its history would be lost. The request fails with `409 CLINIC_IN_USE`, and `detail` says what uses it: "This clinic cannot be deleted. It is used by 2 visits and 1 expense." Nothing changes. To delete the clinic, first move or delete those records.

## Visits

`GET /visits` filters: `memberId`, `from`, `to`, `clinicId`, `treatmentType`, `toothNumber`. With both `treatmentType` and `toothNumber`, one treatment must match both. `sort` is `newest` (default) or `oldest`, by `visitDate`. Each item includes `member`, `clinic: { id, name }` or `null`, `totalsByCurrency`, `expenseCount` and `attachmentCount` (files of the visit and of its expenses).

`POST /visits`

```json
{
  "familyMemberId": "66f0c0a1b2c3d4e5f6a7b901",
  "visitDate": "2026-12-21",
  "clinicId": "66f0c0a1b2c3d4e5f6a7b8c9",
  "dentist": { "name": "Dr. Novak", "specialty": null },
  "treatments": [
    { "type": "crown", "description": "Ceramic", "toothNumbers": [16] },
    { "type": "cleaning", "description": null, "toothNumbers": [] }
  ],
  "notes": "Check again in six months"
}
```

`familyMemberId` and `visitDate` are required. The response adds `id`, treatment IDs, `toothSystem` (always `FDI`), `clinic`, `source` and timestamps.

With another `familyMemberId`, a `PATCH` moves the visit with its expenses and files.

When `treatments` is sent in a `PATCH`, items with a known `id` keep it, items without one are new, and missing items are removed.

`GET /visits/:id` returns the visit plus:

```json
{
  "clinic": { "id": "66f0c0a1b2c3d4e5f6a7b8c9", "name": "SmileClinic", "address": null, "phone": null },
  "expenses": [],
  "totalsByCurrency": [{ "currency": "EUR", "total": "400.00", "count": 1 }],
  "attachments": []
}
```

`attachments` contains files linked to the visit and files linked to its expenses.

`GET /dentists?search=` returns up to 20 names already used: `{ "items": [{ "name": "Dr. Novak", "specialty": null, "visitCount": 3 }] }`.

## Teeth

Baby teeth have the numbers 51 to 85 and names such as "upper right second baby molar". Both endpoints need a `memberId`, because teeth of different people are never mixed. `GET /teeth?memberId=` returns only teeth with recorded treatments:

```json
{ "items": [{ "toothNumber": 16, "name": "upper right first molar", "treatmentCount": 2, "lastTreatedOn": "2026-12-21" }] }
```

`GET /teeth/:toothNumber/history` is a paged list with the usual list fields plus `toothNumber` and `name`. Each item contains only the treatments that involved this tooth:

```json
{
  "toothNumber": 16,
  "name": "upper right first molar",
  "items": [
    {
      "visitId": "66f0c0a1b2c3d4e5f6a7b8d0",
      "visitDate": "2026-12-21",
      "clinic": { "id": "66f0c0a1b2c3d4e5f6a7b8c9", "name": "SmileClinic" },
      "dentist": { "name": "Dr. Novak", "specialty": null },
      "treatments": [{ "id": "66f0c0a1b2c3d4e5f6a7b8d1", "type": "crown", "description": "Ceramic", "toothNumbers": [16] }]
    }
  ],
  "page": 1, "pageSize": 20, "totalItems": 1
}
```

No cost is given, because expenses are not split between teeth (BR-7).

## Expenses

`GET /expenses` filters: `memberId`, `from`, `to`, `currency`, `category`, `clinicId`, `visitId`, `linked=true|false` (linked to a visit or not). `sort` is `newest` (default) or `oldest`, by `paymentDate`. Sorting by amount is not offered, because it would rank currencies against each other. `clinicId` matches expenses linked to the clinic directly or through their visit.

`POST /expenses`, here for a visit:

```json
{
  "paymentDate": "2026-12-21",
  "amount": "400.00",
  "currency": "EUR",
  "category": "crown",
  "visitId": "66f0c0a1b2c3d4e5f6a7b8d0",
  "description": "Crown, final payment"
}
```

`visitId`, `clinicId` and `description` are optional. Without a `visitId`, `familyMemberId` is required. With one, the expense has the visit's member, and a different `familyMemberId` is a `VALIDATION_ERROR`. Sending both a `visitId` and a `clinicId` is a `VALIDATION_ERROR`. Linking an existing expense to a visit clears its `clinicId`; setting `clinicId` on a linked expense is a `VALIDATION_ERROR` unless the same request clears `visitId`.

The response adds `id`, `member`, `source`, `attachmentCount`, timestamps, `visit: { id, visitDate }` or `null`, and `clinic: { id, name }` or `null`. `clinic` is the visit's clinic for a linked expense.

If a `PATCH` changes only `currency`, the stored amount must still be valid for the new currency.

## Expense summary

`GET /expenses/summary` accepts the same filters as `GET /expenses`:

```json
{
  "totalsByCurrency": [
    { "currency": "EUR", "total": "1650.00", "count": 4 },
    { "currency": "JPY", "total": "12000", "count": 1 }
  ],
  "byCategory": [
    { "currency": "EUR", "category": "crown", "total": "1500.00", "count": 3 },
    { "currency": "EUR", "category": "diagnostics", "total": "150.00", "count": 1 },
    { "currency": "JPY", "category": "consultation", "total": "12000", "count": 1 }
  ],
  "byMember": [],
  "byMonth": {
    "months": ["2026-11", "2026-12"],
    "series": [
      { "currency": "EUR", "totals": ["1250.00", "400.00"] },
      { "currency": "JPY", "totals": ["0", "12000"] }
    ]
  }
}
```

`months` has no gaps. It covers the first to the last month with a matching expense. Months without expenses are zero, written with the currency's decimal places. There is no combined total in any response. Currencies are sorted alphabetically, because ordering by amount would compare different currencies.

## Dashboard

`GET /dashboard` takes an optional `memberId`, `from` and `to`. Without them it is about the whole family and all time. It returns:

| Field | Content |
|---|---|
| `visitCount` | Number of visits |
| `clinicCount` | All clinics of the family, whatever the filters |
| `totalsByCurrency` | Expenses, per currency |
| `byMember` | The same expenses per member and currency, see [Members of records](#members-of-records) |
| `currentYear` | `{ year, totalsByCurrency }` of the current year. Follows `memberId`, but not the period |
| `recentVisits` | The 5 newest visits |
| `recentExpenses` | The 5 newest expenses, linked or not |
| `recentActivity` | The 8 newest visits and expenses without a visit in one list, for the Overview page |
| `monthlySpending` | The `byMonth` shape for at most 12 months: the last ones of the period, or those until now |

Entries in `recentActivity` are `{ "type": "visit", "date", "visit" }` or `{ "type": "expense", "date", "expense" }`. A linked expense is not listed separately, because its visit already shows the amount.

## Attachments

`GET /attachments` filters: `memberId`, `kind`, `visitId`, `expenseId`, `linked=true|false`. Newest first.

`POST /attachments` takes `multipart/form-data` with one `file`, its `kind`, and `visitId`, `expenseId` or, without a link, `familyMemberId`:

```bash
curl -F "file=@receipt-december.pdf" -F kind=receipt -F expenseId=66f0c0a1b2c3d4e5f6a7b8d5 \
  -H "Authorization: Bearer $TOKEN" http://127.0.0.1:3000/api/v1/attachments
```

| Check | Error |
|---|---|
| Up to 20 MB (20 × 1024 × 1024 bytes) | `FILE_TOO_LARGE` |
| Extension `.pdf`, `.jpg`, `.jpeg`, `.png` or `.webp` | `UNSUPPORTED_FILE_TYPE` |
| Declared type and first bytes match the extension. `application/octet-stream` counts as "unknown" and is accepted | `UNSUPPORTED_FILE_TYPE` |
| Not empty | `VALIDATION_ERROR` for `file` |

The stored `fileName` is cleaned: no folders, control characters or characters that Windows refuses, and at most 255 characters.

```json
{
  "id": "66f0c0a1b2c3d4e5f6a7b8e0",
  "member": { "id": "66f0c0a1b2c3d4e5f6a7b901", "firstName": "Ann", "lastName": "Novak", "isArchived": false },
  "kind": "receipt",
  "visitId": null,
  "expenseId": "66f0c0a1b2c3d4e5f6a7b8d5",
  "fileName": "receipt-december.pdf",
  "mimeType": "application/pdf",
  "size": 182044,
  "createdAt": "2026-12-22T10:05:00.000Z"
}
```

`GET /attachments/:id/content` returns the file for display. Add `?download=true` to force a download. There is no public address for a file: this endpoint needs the access token like all others, so a plain link or `<img>` cannot load it. The web app loads the file and shows it from memory.

`DELETE /attachments/:id` deletes the record and the file permanently.

`PATCH` accepts `kind`, `visitId`, `expenseId` and, for a file without a link, `familyMemberId`. To move a file from a visit to an expense, set one and clear the other in the same request.

## Export

`GET /exports/dental-history` downloads the dental history as `toothwallet-history-YYYY-MM-DD.pdf`, or as `.json`.

| Parameter | Meaning |
|---|---|
| `memberId` | **Required.** Whose history. An unknown one is a 404 |
| `format` | `pdf` (default) or `json`. Both contain the same data |
| `name` | Printed on the PDF instead of the member's name, up to 120 characters. Not stored, and not logged, because the API never logs query strings |
| `from`, `to` | Period of visits, and of expenses without a visit |
| `includeExpenses` | `true` by default. If `false`, receipts are left out of the file lists too |
| `includeNotes` | `false` by default, because the file is often shared |
| `language` | `en` (default) or `uk`. Language of the PDF. The JSON is the same in every language |

The document contains visits, oldest first, with their files listed by name; the same treatments grouped by tooth; and, if requested, expenses with exact totals per currency. An expense of an included visit is always listed with it, even if it was paid outside the period, and the totals cover exactly the listed expenses. An expense of a visit outside the period is not included, even if it was paid inside it; the PDF says so. Fields that were not requested are `null`.

The PDF groups expenses by currency, each with its own table and total. Files without a link have no place in a timeline and are not listed. Dates look like "21 Dec 2026" and amounts like "1,200.50", whatever the display settings of the web app are.

## Errors

```json
{
  "type": "about:blank",
  "title": "Validation failed",
  "status": 400,
  "code": "VALIDATION_ERROR",
  "detail": "One or more fields are invalid.",
  "requestId": "0b9f3c1e",
  "errors": [{ "path": "treatments.0.toothNumbers.0", "code": "INVALID_TOOTH", "message": "Not a tooth in FDI notation." }]
}
```

Content type: `application/problem+json`. Clients rely on `code`; `title`, `detail` and `message` are English text for developers.

### Error codes

| Code | HTTP | MCP | Meaning |
|---|---|---|---|
| `VALIDATION_ERROR` | 400 | Yes | Input has the wrong shape or an invalid value |
| `FORBIDDEN_ORIGIN` | 403 | No | `Host` or `Origin` is not allowed |
| `NOT_FOUND` | 404 | Yes | The requested record does not exist |
| `CLINIC_IN_USE` | 409 | No | The clinic is used by visits or expenses |
| `FILE_TOO_LARGE` | 413 | No | Upload exceeds the limit |
| `UNSUPPORTED_FILE_TYPE` | 415 | No | Not an accepted type, or content that does not match the name |
| `REFERENCE_NOT_FOUND` | 422 | Yes | A referenced clinic, visit or expense does not exist |
| `DRAFT_NOT_FOUND` | none | Yes | Unknown or already removed draft |
| `DRAFT_EXPIRED` | none | Yes | Draft is older than 1 hour |
| `DRAFT_CANCELLED` | none | Yes | Draft was cancelled or replaced |
| `DRAFT_ALREADY_CONFIRMED` | none | Yes | A saved draft cannot be cancelled or replaced |
| `DRAFT_INCOMPLETE` | none | Yes | Needed fields are missing |
| `DRAFT_TYPE_MISMATCH` | none | Yes | The draft belongs to another confirm tool |
| `CONFIRMATION_DECLINED` | none | Yes | The user chose not to save |
| `CONFIRMATION_UNANSWERED` | none | Yes | The user did not answer |
| `CONFIRMATION_UNAVAILABLE` | none | Yes | The agent's app cannot ask the user |
| `GOOGLE_SIGN_IN_FAILED` | 401 | No | The Google sign-in was not accepted |
| `ACCOUNT_CONFLICT` | 409 | No | The Google account cannot be used, because another user has its address |
| `GOOGLE_UNAVAILABLE` | 503 | No | Google cannot be reached |
| `UNAUTHENTICATED` | 401 | No | No valid token |
| `REFRESH_CONFLICT` | 409 | No | Another request has just refreshed the session |
| `TOO_MANY_REQUESTS` | 429 | No | Limit per minute exceeded |
| `INTERNAL_ERROR` | 500 | Yes | Unexpected failure |

Field-level codes: `REQUIRED`, `INVALID_FORMAT`, `INVALID_VALUE`, `TOO_LONG`, `INVALID_TOOTH`, `INVALID_CURRENCY`, `INVALID_AMOUNT`, `DATE_IN_FUTURE`, `NOT_FOUND`. `DATE_IN_FUTURE` is raised by `application` and reported in the same `VALIDATION_ERROR` format. `NOT_FOUND` appears in `REFERENCE_NOT_FOUND` errors and names the field with the unknown ID.

A malformed ID in the address is treated like an unknown one: `404 NOT_FOUND`.

## Family management

Rules: [ARCHITECTURE.md](ARCHITECTURE.md#authorization).

All endpoints need an access token. There is no family ID in any address: `me` is the family of the signed-in user. A `familyId` in a body or filter is refused with `VALIDATION_ERROR`.

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/families/me` | 200 | |
| PATCH | `/families/me` | 200 | 400 |
| GET | `/families/me/members` | 200 | 400 |
| POST | `/families/me/members` | 201 | 400 |
| GET | `/families/me/members/:id` | 200 | 404 |
| PATCH | `/families/me/members/:id` | 200 | 400, 404 |
| DELETE | `/families/me/members/:id` | 204, **archives** | 404, 409 `OWNER_NOT_ARCHIVABLE` |
| POST | `/families/me/members/:id/restore` | 200 | 404 |

All can also answer 401.

`GET /families/me`:

```json
{
  "id": "66f0c0a1b2c3d4e5f6a7b900",
  "name": "Novak",
  "members": [
    {
      "id": "66f0c0a1b2c3d4e5f6a7b901",
      "firstName": "Ann",
      "lastName": "Novak",
      "relationship": "self",
      "dateOfBirth": null,
      "archivedAt": null
    }
  ]
}
```

- `members` contains the active members: the owner first, then in the order they were added. The family page needs only this request.
- `GET /families/me/members` returns `{ "items": [] }` with the same content. `?archived=true` returns the archived ones instead. The list is not paged.
- `PATCH /families/me` accepts `name`.
- Creating a member needs `firstName` and `relationship` (`spouse`, `child` or `other`). `lastName` and `dateOfBirth` are optional.
- Updating accepts the same fields. For the owner's profile, `relationship` is refused with `VALIDATION_ERROR`; the other fields can be changed.
- `DELETE` never removes data. An archived member is no longer found under `/members/:id`, except by `restore`.

### Members of records

Visits, expenses and files contain `member`, also when that person is archived:

```json
{ "member": { "id": "66f0c0a1b2c3d4e5f6a7b901", "firstName": "Ann", "lastName": "Novak", "isArchived": false } }
```

| Request | Rule |
|---|---|
| `memberId` in a filter | Limits a list or total to one member, who may be archived. Without it, the whole family. An unknown one gives an empty list |
| `familyMemberId` in a body | An active member of the own family. Otherwise 422 `REFERENCE_NOT_FOUND`, or 409 `MEMBER_ARCHIVED` |
| A record of an archived member | Can be read, corrected and deleted. Nothing can be added to it or linked with it |

`byMember`, in the dashboard and the expense summary, has one entry per member and currency, in the order of the family. It includes archived members and leaves out who has no expenses. Per currency, the entries add up to `totalsByCurrency`:

```json
[{ "member": { "id": "66f0c0a1b2c3d4e5f6a7b901", "firstName": "Ann", "lastName": "Novak", "isArchived": false }, "currency": "EUR", "total": "400.00", "count": 1 }]
```

`GET /treatments` and `GET /appointments` are not planned. Treatments are part of visits, and appointments do not exist.

### New error codes

| Code | HTTP | MCP | Meaning |
|---|---|---|---|
| `OWNER_NOT_ARCHIVABLE` | 409 | No | The owner's profile cannot be archived |
| `MEMBER_ARCHIVED` | 409 | Yes | New records cannot be added for an archived member |

An unknown member and a member of another family give the same answer: 404 in an address, `REFERENCE_NOT_FOUND` in a body, and an empty list for a filter.
