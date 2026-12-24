# Toothwallet: Data Model

## 1. Overview

Ten collections: `dental_visits`, `expenses`, `clinics`, `attachments`, `agent_drafts`, `agent_audit_logs`, `users`, `sessions`, `families` and `family_members`. The last two are described in [section 11](#11-family-management). `users` is filled by signing in with Google and `sessions` holds one document for each signed-in browser. Treatments and dentist details are embedded in visits.

The implementation is in `packages/database`: Mongoose schemas in `schemas/`, stored types in `documents.ts`, repositories in `repositories/`. The types used outside it are in `packages/domain/src/records.ts`.

```mermaid
erDiagram
    CLINIC ||--o{ VISIT : "hosts"
    CLINIC ||--o{ EXPENSE : "without visit"
    VISIT ||--o{ TREATMENT : "embeds"
    VISIT ||--o{ EXPENSE : "may have"
    VISIT ||--o{ ATTACHMENT : "may have"
    EXPENSE ||--o{ ATTACHMENT : "may have"

    CLINIC {
        ObjectId _id
        ObjectId familyId
        string name
        string address
        string phone
    }
    VISIT {
        ObjectId _id
        ObjectId familyId
        ObjectId familyMemberId
        string visitDate
        ObjectId clinicId
        object dentist
        array treatments
        string notes
    }
    TREATMENT {
        ObjectId _id
        string type
        string description
        array toothNumbers
        string toothSystem
    }
    EXPENSE {
        ObjectId _id
        ObjectId familyId
        ObjectId familyMemberId
        ObjectId visitId
        ObjectId clinicId
        string paymentDate
        Decimal128 amount
        string currency
        string category
    }
    ATTACHMENT {
        ObjectId _id
        ObjectId familyId
        ObjectId familyMemberId
        ObjectId visitId
        ObjectId expenseId
        string kind
        string storageKey
    }
```

`agent_drafts` and `agent_audit_logs` are omitted from the diagram because no record depends on them.

## 2. Embed or reference

| Data | Choice | Reason |
|---|---|---|
| Treatments | Embedded in visit | Always read with the visit, at most 30, edited together |
| Teeth | Number array in treatment | Fixed set of 52 values, so no collection is needed |
| Dentist | Embedded in visit | The brief asks for dentist information, not dentist management. Records who treated the user at that time |
| Clinic | Separate, referenced | Shared by many visits and expenses; a corrected phone number should apply everywhere |
| Expense | Separate, optional reference to visit | Exists without a visit; filtered and aggregated on its own |
| Attachment | Separate, optional reference | Linked to a visit, an expense or neither |
| Draft | Separate | Different lifetime, expires automatically |
| Audit entry | Separate | Only ever added, outlives the draft it describes |

**If dentists later need their own pages**, a `dentists` collection can be built from the distinct embedded names. Until then, suggestions come from a distinct query.

## 3. Conventions

- Every record has `familyId`, the boundary of all data ([ADR 0007](DECISIONS/0007-family-management.md)). `users` and `sessions` do not, because they come before the family.
- Visits, expenses and files also have `familyMemberId`: whom they are about. Clinics are shared by the family.
- Timestamps are UTC dates. Records have `createdAt` and `updatedAt`; attachments only `createdAt`, audit entries only `timestamp`.
- `clinics`, `dental_visits` and `expenses` have `source`: `web` or `mcp`, showing how the record was created. Later edits do not change it.
- Text limits count characters, so an emoji such as 🦷 counts as one, in the API and in the database.
- Calendar dates are `YYYY-MM-DD` strings. A MongoDB `Date` would add a time and zone, and a visit could then move to another day. The strings sort correctly, and the first seven characters give the month.
- Missing optional values are stored as `null`.
- Strings are trimmed; empty strings become `null`.
- Enum values are lowercase codes, translated only in the UI and PDF.
- References are plain ObjectIds. `application` checks that they exist and belong to the same family, because MongoDB does not.

## 4. Collections

### `clinics`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `familyId` | ObjectId | Required |
| `name` | string | Required, 1–120 |
| `address` | string \| null | Up to 300. Free text, since address formats vary by country |
| `phone` | string \| null | Up to 40. Stored as typed |
| `notes` | string \| null | Up to 5,000 |
| `source` | enum | `web`, `mcp` |

### `dental_visits`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `familyId` | ObjectId | Required |
| `familyMemberId` | ObjectId | Required. Who was treated |
| `visitDate` | string | Required, real date from 1900 onwards |
| `clinicId` | ObjectId \| null | |
| `dentist` | object \| null | `{ name: 1–120, specialty: up to 120 or null }` |
| `treatments` | array | 0–30 items |
| `treatments[]._id` | ObjectId | Generated. Kept when the visit is edited |
| `treatments[].type` | enum | Treatment type |
| `treatments[].description` | string \| null | Up to 500. Required when type is `other` |
| `treatments[].toothNumbers` | int[] | 0–52 unique FDI numbers, stored sorted. Empty when no tooth applies or it is not remembered |
| `treatments[].toothSystem` | enum | Always `FDI` |
| `notes` | string \| null | Up to 5,000 |
| `source` | enum | `web`, `mcp` |

### `expenses`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `familyId` | ObjectId | Required |
| `familyMemberId` | ObjectId | Required. With a `visitId`, always the visit's |
| `visitId` | ObjectId \| null | |
| `clinicId` | ObjectId \| null | Only when `visitId` is `null`; otherwise the visit's clinic applies |
| `paymentDate` | string | Required, real date from 1900 onwards. May differ from the visit date |
| `amount` | Decimal128 | Required, above 0, up to 12 integer digits, exactly the currency's decimal places |
| `currency` | string | Required, ISO 4217 code, uppercase |
| `category` | enum | Required |
| `description` | string \| null | Up to 500 |
| `source` | enum | `web`, `mcp` |

Repositories normalize amounts before saving: `120.5` EUR is stored as `120.50`, and `1200` JPY as `1200`. Because every stored amount has its currency's decimal places, `$sum` returns totals in the same form. The schema rejects JavaScript numbers.

### `attachments`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `familyId` | ObjectId | Required |
| `familyMemberId` | ObjectId | Required. With a link, always that of the visit or expense |
| `kind` | enum | Required |
| `visitId` | ObjectId \| null | At most one of `visitId` and `expenseId` is set |
| `expenseId` | ObjectId \| null | See above |
| `fileName` | string | Required, up to 255, for display and download only |
| `mimeType` | enum | `application/pdf`, `image/jpeg`, `image/png`, `image/webp` |
| `size` | int | Bytes, above 0. The limit of 20 MB is a rule in `domain` |
| `storageKey` | string | Unique. `<familyId>/<random UUID>`. Never returned by the API |

Files are never stored in MongoDB. There is no `updatedAt`: a file does not change, only its links do.

A receipt linked to an expense also appears on that expense's visit page, so it needs only one link.

### `agent_drafts`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `familyId` | ObjectId | Required |
| `agentConnectionId` | ObjectId \| null | `null` in local mode. Reserved for remote agents |
| `operationType` | enum | `create_visit`, `create_expense`, `create_clinic` |
| `payload` | object | Required. Never changed after creation |
| `status` | enum | `pending`, `confirmed`, `cancelled` |
| `missingFields` | string[] | Required fields not provided yet. A draft can be confirmed only when it is empty |
| `result` | object \| null | IDs created by the confirmation: `{ clinicId, visitId, expenseIds }` |
| `expiresAt` | Date | Creation + 1 hour; reset to 24 hours ahead on confirmation or cancellation |

`payload` for `create_visit`:

```json
{
  "visit": {
    "visitDate": "2026-12-21",
    "dentist": { "name": "Dr. Novak" },
    "treatments": [{ "type": "crown", "toothNumbers": [16] }]
  },
  "newClinic": { "name": "SmileClinic" },
  "expenses": [
    { "paymentDate": "2026-12-21", "amount": "400.00", "currency": "EUR", "category": "crown" }
  ]
}
```

`payload` for `create_expense` is a single expense with an optional `visitId` or `clinicId`, and for `create_clinic` the clinic's fields. MongoDB only checks that a payload is an object. Its content is validated by the application layer, both when it is prepared and when it is saved. A draft with missing fields keeps what was given and can never be saved.

```mermaid
stateDiagram-v2
    [*] --> pending: prepare
    pending --> confirmed: confirm
    pending --> cancelled: cancel or replaced
    pending --> [*]: expired after 1 hour
    confirmed --> [*]: removed after 24 hours
    cancelled --> [*]: removed after 24 hours
```

Confirming is one atomic update that requires a pending, unexpired, complete draft, so two simultaneous confirmations cannot both succeed. A confirmed draft is kept for 24 hours so that a repeated confirmation can return the original result.

### `agent_audit_logs`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `familyId` | ObjectId | Required |
| `action` | enum | `prepare`, `confirm`, `cancel` |
| `resourceType` | enum | `agent_draft`, `dental_visit`, `expense`, `clinic` |
| `resourceId` | ObjectId \| null | `null` if the operation failed before anything was created |
| `operationStatus` | enum | `succeeded`, `failed` |
| `timestamp` | Date | Required |

The log says what an agent did, not what a record contains: no names, treatments, amounts or error texts. The repository can only add entries. Entries are kept until a retention rule is decided. Confirming adds one entry for each record that was created.

### `users`

Holds the people who can sign in ([ADR 0006](DECISIONS/0006-google-sign-in.md)). Family members are not users.

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `email` | string | Required, up to 254. As Google wrote it |
| `emailNormalized` | string | Required, unique. Trimmed and in lower case; dots and `+tags` stay |
| `name` | string \| null | Up to 120 |
| `avatarUrl` | string \| null | `https` only |
| `identities` | array | Exactly one: `{ provider: "google", providerId }`. `providerId` is Google's `sub`, unique for each provider |
| `isActive` | boolean | `true` by default |

There is no field for a password or a Google token, and unknown fields are refused.

### `sessions`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Chosen before saving, because the token contains it |
| `userId` | ObjectId | Required. A user can have several sessions |
| `refreshTokenHash` | string | Required. SHA-256 in hexadecimal. Anything else is refused, so a raw token cannot be stored by mistake |
| `previousTokenHash` | string \| null | The hash before the last refresh |
| `rotatedAt` | Date \| null | Time of the last refresh |
| `expiresAt` | Date | Required. MongoDB deletes the session after it |
| `revokedAt` | Date \| null | Set when signing out |

## 5. Enumerations

Defined once in `packages/domain/src/records.ts`.

| Enum | Values |
|---|---|
| Treatment type | `consultation`, `diagnostics`, `cleaning`, `filling`, `root_canal`, `extraction`, `crown`, `implant`, `orthodontics`, `surgery`, `other` |
| Expense category | The treatment types plus `medication`: `consultation`, `diagnostics`, `cleaning`, `filling`, `root_canal`, `extraction`, `crown`, `implant`, `orthodontics`, `surgery`, `medication`, `other` |
| Attachment kind | `xray`, `receipt`, `treatment_plan`, `photo`, `other` |
| Record source | `web`, `mcp` |

Bridges, veneers, dentures, whitening and gum treatment have no type of their own. They are recorded as `other` with a description. Diagnostics includes X-rays. New values can be added later without a migration.

**Currencies.** Active ISO 4217 codes, without metals, funds and accounting units. BGN and HRK are also accepted, although the euro has replaced them, because older receipts use them.

**FDI teeth.** The first digit is the quadrant from the patient's point of view: 1 upper right, 2 upper left, 3 lower left, 4 lower right. The second digit counts from the midline: 1 central incisor, 2 lateral incisor, 3 canine, 4 first premolar, 5 second premolar, 6 first molar, 7 second molar, 8 third molar. Baby teeth use quadrants 5–8 in the same order, with five teeth each: central and lateral incisor, canine, first and second molar.

## 6. Indexes

| Collection | Index | Serves |
|---|---|---|
| `clinics` | `{ familyId: 1, name: 1, _id: 1 }`, collation `en`, strength 1 | List |
| `dental_visits` | `{ familyId: 1, visitDate: -1, _id: -1 }` | Timeline, recent visits, date range |
| `dental_visits` | `{ familyId: 1, clinicId: 1, visitDate: -1, _id: -1 }` | Clinic filter and summary, clinic-in-use check |
| `dental_visits` | `{ familyId: 1, familyMemberId: 1, visitDate: -1, _id: -1 }` | Timeline of a member |
| `dental_visits` | `{ familyId: 1, familyMemberId: 1, "treatments.toothNumbers": 1, visitDate: -1, _id: -1 }` | Tooth history |
| `expenses` | `{ familyId: 1, paymentDate: -1, _id: -1 }` | List, recent expenses, statistics |
| `expenses` | `{ familyId: 1, familyMemberId: 1, paymentDate: -1, _id: -1 }` | Expenses of a member |
| `expenses` | `{ familyId: 1, currency: 1, paymentDate: -1, _id: -1 }` | One currency over time |
| `expenses` | `{ familyId: 1, visitId: 1 }` | Visit page, unlinking |
| `expenses` | `{ familyId: 1, clinicId: 1 }` | Clinic filter and summary, clinic-in-use check |
| `attachments` | `{ familyId: 1, createdAt: -1, _id: -1 }` | Files view |
| `attachments` | `{ familyId: 1, familyMemberId: 1, createdAt: -1, _id: -1 }` | Files of a member |
| `attachments` | `{ familyId: 1, visitId: 1 }` | Visit page, unlinking |
| `attachments` | `{ familyId: 1, expenseId: 1 }` | Expense page, unlinking |
| `attachments` | `{ storageKey: 1 }`, unique | Two records never share a file |
| `agent_drafts` | `{ expiresAt: 1 }`, TTL 0 s | Automatic removal |
| `agent_audit_logs` | `{ familyId: 1, timestamp: -1 }` | Recent agent activity |
| `users` | `{ emailNormalized: 1 }`, unique | One user per address |
| `users` | `{ "identities.provider": 1, "identities.providerId": 1 }`, unique | Sign-in; one user per Google account |
| `sessions` | `{ userId: 1 }` | Sessions of a user |
| `sessions` | `{ expiresAt: 1 }`, TTL 0 s | Automatic removal |

Category and treatment type have few distinct values and are filtered after another index. The TTL job runs about once a minute, so confirming a draft also checks `expiresAt`.

## 7. Integrity

| Operation | Behaviour | Transaction |
|---|---|---|
| Delete visit | On its expenses, sets `visitId` to `null` and `clinicId` to the visit's clinic. On its attachments, sets `visitId` to `null`. Then deletes it | Yes |
| Delete expense | Sets `expenseId` to `null` on its attachments, then deletes it | Yes |
| Delete clinic | Refused with `CLINIC_IN_USE` if any visit or expense references it | No |
| Delete attachment | Deletes the document, then the file | No |
| Confirm draft | Marks the draft confirmed, creates clinic (if new), visit and expenses, stores the result | Yes |

Deleting a clinic has a small race: a visit or expense could be created between the check and the delete. With one user this is acceptable; a missing clinic is displayed as "Unknown clinic".

If two sessions edit the same record, the last save wins. This is acceptable for one user and should be revisited with multi-user support.

## 8. Schema validation and changes

- Mongoose schemas reject unknown fields, both in documents and in queries.
- Updates load the document, change it and save it, so every rule runs, including those that involve two fields (amount and currency, visit and clinic).
- Rules that need other records or the current time are checked by the application layer: references exist and belong to the same family, and dates are not in the future.
- Query filters are sanitized. An operator such as `$gte` works only where a repository marks it as trusted, so input can never become a query operator.
- Validation errors name the field but never the value.
- MongoDB `$jsonSchema` validators are not used. Every write goes through the repositories, so they would duplicate rules without adding protection.
- Additive changes need no migration: new fields are nullable, and reads apply defaults.
- Breaking changes use a numbered, repeatable script in `packages/database/migrations`, run by hand. No migration framework is needed yet.
- Indexes are created by `pnpm db:indexes`, which `pnpm db:up` also runs. It removes indexes that are no longer defined. `autoIndex` is off so that two processes do not compete at startup.

## 9. Sample data

`pnpm db:seed` adds invented clinics, visits and expenses in USD, EUR and JPY, dated relative to today. It does nothing if there are records already. `pnpm db:seed --reset` **deletes all records** first.

## 10. Aggregation example

Monthly totals per currency:

```js
[
  { $match: { familyId, paymentDate: { $gte: '2026-01-01', $lte: '2026-12-31' } } },
  { $group: {
      _id: { currency: '$currency', month: { $substrBytes: ['$paymentDate', 0, 7] } },
      total: { $sum: '$amount' },
      count: { $sum: 1 } } },
  { $sort: { '_id.currency': 1, '_id.month': 1 } }
]
```

`$sum` over `Decimal128` stays in decimal arithmetic. `currency` is part of every `$group` key that contains an amount.

## 11. Family management

Decision: [ADR 0007](DECISIONS/0007-family-management.md). Rules: [ARCHITECTURE.md](ARCHITECTURE.md#14-family-management). The indexes of the records are in [section 6](#6-indexes).

```mermaid
erDiagram
    USER ||--|| FAMILY : "owns"
    USER ||--o{ SESSION : "has"
    FAMILY ||--|{ FAMILY_MEMBER : "has"
    FAMILY ||--o{ CLINIC : "shares"
    FAMILY_MEMBER ||--o{ VISIT : "was treated"
    FAMILY_MEMBER ||--o{ EXPENSE : "is for"
    FAMILY_MEMBER ||--o{ ATTACHMENT : "is about"
    CLINIC ||--o{ VISIT : "hosts"
    CLINIC ||--o{ EXPENSE : "without visit"
    VISIT ||--o{ TREATMENT : "embeds"
    VISIT ||--o{ EXPENSE : "may have"
    VISIT ||--o{ ATTACHMENT : "may have"
    EXPENSE ||--o{ ATTACHMENT : "may have"

    USER {
        ObjectId _id
        string emailNormalized
        array identities
    }
    SESSION {
        ObjectId _id
        ObjectId userId
        string refreshTokenHash
    }
    FAMILY {
        ObjectId _id
        ObjectId ownerUserId
        string name
    }
    FAMILY_MEMBER {
        ObjectId _id
        ObjectId familyId
        string firstName
        string lastName
        string relationship
        string dateOfBirth
        Date archivedAt
    }
    CLINIC {
        ObjectId _id
        ObjectId familyId
        string name
    }
    VISIT {
        ObjectId _id
        ObjectId familyId
        ObjectId familyMemberId
        string visitDate
        array treatments
    }
    TREATMENT {
        ObjectId _id
        string type
        array toothNumbers
    }
    EXPENSE {
        ObjectId _id
        ObjectId familyId
        ObjectId familyMemberId
        string paymentDate
        Decimal128 amount
    }
    ATTACHMENT {
        ObjectId _id
        ObjectId familyId
        ObjectId familyMemberId
        string storageKey
    }
```

### `families`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `ownerUserId` | ObjectId | Required, never changes |
| `name` | string | Required, 1–120. At first the owner's last name from Google, otherwise the first name, otherwise the part of the address before "@" |
| `createdAt`, `updatedAt` | Date | |

The web app shows "Novak family" by adding the word itself, so no English text is stored.

### `family_members`

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | |
| `familyId` | ObjectId | Required, never changes |
| `firstName` | string | Required, 1–120 |
| `lastName` | string \| null | Up to 120 |
| `relationship` | enum | `self`, `spouse`, `child`, `other`. `self` is set only by Toothwallet |
| `dateOfBirth` | string \| null | Real date from 1900 onwards, not in the future. A calendar date like all others, not a MongoDB `Date` |
| `archivedAt` | Date \| null | `null` means active |
| `createdAt`, `updatedAt` | Date | |

`isActive` is not stored: `archivedAt` already says it, and two fields could contradict each other. No picture is stored; the web app shows initials.

### The member of a record

**The member of linked records.** An expense of a visit has the visit's member, and a file has the member of its visit or expense. Different values are refused. If the member of a visit is corrected, its expenses and files change in the same transaction. The field is stored on each of them, because totals and lists per member need it.

### Indexes

| Collection | Index | Serves |
|---|---|---|
| `families` | `{ ownerUserId: 1 }`, unique | One family per user; found with every request |
| `family_members` | `{ familyId: 1, createdAt: 1 }` | List |
| `family_members` | `{ familyId: 1 }`, unique, only where `relationship` is `self` | Exactly one owner profile |

### Integrity

| Operation | Behaviour | Transaction |
|---|---|---|
| First sign-in | Creates user, family and `self` profile | Yes |
| Archive a member | Sets `archivedAt`. No record changes | No |
| Restore a member | Clears `archivedAt` | No |
| Change the member of a visit | Also changes its expenses and files | Yes |

A member is never deleted, so no record can lose its member.

### Records from before

Until December 2026, records had an `ownerId` and did not say whom they were about. `pnpm db:migrate` converts them:

1. It saves a backup in `data/backups`.
2. In **one transaction**, `ownerId` becomes `familyId` with the same value, and every visit, expense and file is assigned to the owner's own profile. If anything fails, nothing has changed.
3. Drafts of AI agents that still wait for an answer are deleted, because they do not name anyone.

It can be repeated safely. If nobody has signed in yet, it creates a profile named "Me". The first sign-in with `LOCAL_OWNER_EMAIL` creates the family with the ID `LOCAL_OWNER_ID` and gives that profile the real name.

**Until then, nothing opens old records.** `Database.open` looks for them and refuses, so the API and the MCP server report the database as unavailable and log the command. Otherwise all records would seem to be gone, and new ones would be mixed in. Backups are an exception, and restoring an old backup converts it.

File keys start with the same ID and stay valid. Records of other people that were entered so far can be moved by editing the visit.
