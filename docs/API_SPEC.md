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

Drafts have no REST endpoints. They exist only for MCP.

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

`GET /visits` filters: `from`, `to`, `clinicId`, `treatmentType`, `toothNumber`. With both `treatmentType` and `toothNumber`, one treatment must match both. `sort` is `newest` (default) or `oldest`, by `visitDate`. Each item includes `clinic: { id, name }` or `null`, `totalsByCurrency`, `expenseCount` and `attachmentCount` (files of the visit and of its expenses).

`POST /visits`

```json
{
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

Only `visitDate` is required. The response adds `id`, treatment IDs, `toothSystem` (always `FDI`), `clinic`, `source` and timestamps.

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

`GET /teeth` returns only teeth with recorded treatments:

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

`GET /expenses` filters: `from`, `to`, `currency`, `category`, `clinicId`, `visitId`, `linked=true|false` (linked to a visit or not). `sort` is `newest` (default) or `oldest`, by `paymentDate`. Sorting by amount is not offered, because it would rank currencies against each other. `clinicId` matches expenses linked to the clinic directly or through their visit.

`POST /expenses`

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

`visitId`, `clinicId` and `description` are optional. Sending both a `visitId` and a `clinicId` is a `VALIDATION_ERROR`. Linking an existing expense to a visit clears its `clinicId`; setting `clinicId` on a linked expense is a `VALIDATION_ERROR` unless the same request clears `visitId`.

The response adds `id`, `source`, `attachmentCount`, timestamps, `visit: { id, visitDate }` or `null`, and `clinic: { id, name }` or `null`. `clinic` is the visit's clinic for a linked expense.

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

`GET /dashboard` returns:

| Field | Content |
|---|---|
| `visitCount`, `clinicCount` | Numbers of records |
| `totalsByCurrency` | All expenses ever recorded |
| `recentVisits` | The 5 newest visits |
| `recentExpenses` | The 5 newest expenses, linked or not |
| `recentActivity` | The 8 newest visits and expenses without a visit in one list, for the Overview page |
| `monthlySpending` | The `byMonth` shape for the last 12 months, including the current one |

Entries in `recentActivity` are `{ "type": "visit", "date", "visit" }` or `{ "type": "expense", "date", "expense" }`. A linked expense is not listed separately, because its visit already shows the amount.

## Attachments

`GET /attachments` filters: `kind`, `visitId`, `expenseId`, `linked=true|false`. Newest first.

`POST /attachments` takes `multipart/form-data` with one `file`, its `kind`, and optionally `visitId` or `expenseId`:

```bash
curl -F "file=@receipt-december.pdf" -F kind=receipt http://127.0.0.1:3000/api/v1/attachments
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
  "kind": "receipt",
  "visitId": null,
  "expenseId": "66f0c0a1b2c3d4e5f6a7b8d5",
  "fileName": "receipt-december.pdf",
  "mimeType": "application/pdf",
  "size": 182044,
  "createdAt": "2026-12-22T10:05:00.000Z"
}
```

`GET /attachments/:id/content` returns the file for display. Add `?download=true` to force a download. There is no public address for a file: this endpoint has the same access rules as all others, and other websites cannot embed it.

`DELETE /attachments/:id` deletes the record and the file permanently.

`PATCH` accepts `kind`, `visitId` and `expenseId`. To move a file from a visit to an expense, set one and clear the other in the same request.

## Export

`GET /exports/dental-history` downloads the dental history as `toothwallet-history-YYYY-MM-DD.pdf`, or as `.json`.

| Parameter | Meaning |
|---|---|
| `format` | `pdf` (default) or `json`. Both contain the same data |
| `name` | Name to print on the PDF, up to 120 characters. Not stored, and not logged, because the API never logs query strings |
| `from`, `to` | Period of visits, and of expenses without a visit |
| `includeExpenses` | `true` by default. If `false`, receipts are left out of the file lists too |
| `includeNotes` | `false` by default, because the file is often shared |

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
  "errors": [{ "path": "treatments.0.toothNumbers.0", "code": "INVALID_TOOTH", "message": "19 is not a permanent tooth in FDI notation." }]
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
| `INTERNAL_ERROR` | 500 | Yes | Unexpected failure |

Field-level codes: `REQUIRED`, `INVALID_FORMAT`, `INVALID_VALUE`, `TOO_LONG`, `INVALID_TOOTH`, `INVALID_CURRENCY`, `INVALID_AMOUNT`, `DATE_IN_FUTURE`, `NOT_FOUND`. `DATE_IN_FUTURE` is raised by `application` and reported in the same `VALIDATION_ERROR` format. `NOT_FOUND` appears in `REFERENCE_NOT_FOUND` errors and names the field with the unknown ID.

A malformed ID in the address is treated like an unknown one: `404 NOT_FOUND`.
