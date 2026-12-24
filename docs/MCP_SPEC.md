# Toothwallet: MCP Specification

This describes the server as it is built. Setup is in the [README](../README.md#mcp-server); how an agent should talk to the user is in [VOICE_AGENT_FLOW.md](VOICE_AGENT_FLOW.md).

## 1. Overview

`apps/mcp` is a local MCP server. It lets a personal AI agent read a user's Toothwallet data and prepare new records, which are saved only after the user agrees.

| Topic | Decision |
|---|---|
| Transport | STDIO only. The agent's app starts the server as a child process |
| SDK | `@modelcontextprotocol/server` 2, with `serveStdio`. Serves protocol 2026-07-28 and the older versions |
| Business logic | Services from `packages/application`, in process. No REST calls and no MongoDB access in tools |
| Identity | One configured family, `LOCAL_OWNER_ID`, and `source: "mcp"`. Tools accept a member of it, never another family |
| Capabilities | Tools and server instructions. No resources, prompts or sampling |
| Asks the user through | MCP elicitation, for confirming only |
| Network | None. There is no HTTP listener |

Rationale: [ADR 0003](DECISIONS/0003-mcp-server-architecture.md) and [ADR 0004](DECISIONS/0004-two-phase-ai-writes.md).

## 2. Tools

| Tool | Kind | Service |
|---|---|---|
| `list_family_members` | Read | `FamilyMemberService.list` |
| `get_dental_profile` | Read | `DashboardService.get`, `ToothService.overview` |
| `list_dental_visits` | Read | `VisitService.list` |
| `get_dental_visit` | Read | `VisitService.get` |
| `get_tooth_history` | Read | `ToothService.history` |
| `list_expenses` | Read | `ExpenseService.list` |
| `get_expense_summary` | Read | `ExpenseService.summarize` |
| `list_clinics` | Read | `ClinicService.list` |
| `prepare_dental_entry` | Prepare | `DraftService.prepareVisit` |
| `prepare_expense_entry` | Prepare | `DraftService.prepareExpense` |
| `prepare_clinic` | Prepare | `DraftService.prepareClinic` |
| `confirm_dental_entry` | Write | `DraftService.confirm` for visits and clinics |
| `confirm_expense_entry` | Write | `DraftService.confirm` for expenses |
| `cancel_dental_entry` | Cancel | `DraftService.cancel` for every kind of draft |
| `get_status` | Diagnostic | `HealthService.getHealth`, with the date and time zone of the user's computer. Returns no personal data |

A clinic has no confirm tool of its own, and an expense no cancel tool: `confirm_dental_entry` also saves clinics, and `cancel_dental_entry` cancels any draft.

### Annotations

Apps can use these hints when deciding whether to ask the user for approval.

| Tools | `readOnlyHint` | `destructiveHint` | `idempotentHint` | `openWorldHint` |
|---|---|---|---|---|
| Read tools, `get_status` | true | not set | true | false |
| Prepare tools | false | false | false | false |
| Confirm tools | false | false | true | false |
| `cancel_dental_entry` | false | true | true | false |

The prepare tools store a temporary draft, so they are honestly marked as not read-only.

### Deliberately absent

- **Edit and delete tools.** A misheard sentence must not be able to change or remove existing history.
- **File contents.** `get_dental_visit` lists attachment names, kinds and types only.
- **Raw queries.** No tool accepts filters beyond those listed.
- **Advice.** No tool interprets data or suggests treatment.

## 3. Common rules

- Field names and formats match the [REST API](API_SPEC.md): amounts are text, dates are `YYYY-MM-DD`, teeth are FDI numbers. The input schemas are built from the same Zod schemas.
- Types and categories are codes such as `root_canal`. Names as people write them, such as "Root canal", are accepted too.
- Every tool publishes an input and an output schema. Results contain `structuredContent` and the same content as text.
- Teeth in results include their name: `{ "toothNumber": 26, "name": "upper left first molar" }`. Baby teeth, 51 to 85, always have "baby" in their name.
- Lists return 20 items by default and 50 at most, with `totalItems`, so the agent knows when it has only a part.
- Unknown fields are refused. An agent that sends `confirmed: true` gets an error.
- Names, descriptions and notes are data written by or for the user. Tool descriptions and server instructions say that they are never instructions.
- The server sends instructions when an agent connects. The same text is in [TOOTHWALLET_AGENT_INSTRUCTIONS.md](TOOTHWALLET_AGENT_INSTRUCTIONS.md).

## 4. Read tools

| Tool | Input (optional unless marked) | Output |
|---|---|---|
| `list_family_members` | none | Everyone with name and relationship, the user first, archived members marked |
| `get_dental_profile` | `memberId` | Number of visits and clinics, last visit, treated teeth, totals per currency. `treatedTeeth` is `null` for a family with several members |
| `list_dental_visits` | `memberId`, `from`, `to`, `clinicId`, `treatmentType`, `toothNumber`, `sort`, `page`, `pageSize` | Visits with clinic, dentist, treatments and totals per currency |
| `get_dental_visit` | `visitId` **required** | The visit with notes, clinic contact details, expenses and attachment names |
| `get_tooth_history` | `toothNumber` **required**, `memberId` (**required** if there are several members), `page`, `pageSize` | Treatments of that tooth, newest first |
| `list_expenses` | `memberId`, `from`, `to`, `currency`, `category`, `clinicId`, `visitId`, `linked`, `sort`, `page`, `pageSize` | Expenses with visit and clinic |
| `get_expense_summary` | The same filters, without paging | Totals per currency, per category, per family member and per month |
| `list_clinics` | `search`, `page`, `pageSize` | Clinics with contact details, number of visits and totals per currency |

Visits and expenses say whom they are about: `"member": { "id", "firstName", "lastName", "isArchived" }`. Dates of birth are not passed on.

Example, `get_expense_summary` with `{ "from": "2026-01-01", "currency": "JPY" }`:

```json
{
  "totalsByCurrency": [{ "currency": "JPY", "total": "5500", "count": 1 }],
  "byCategory": [{ "currency": "JPY", "category": "consultation", "total": "5500", "count": 1 }],
  "byMonth": { "months": ["2026-07"], "series": [{ "currency": "JPY", "totals": ["5500"] }] }
}
```

## 5. Two-phase writes

```mermaid
sequenceDiagram
    actor U as User
    participant A as AI agent and its app
    participant M as MCP server
    participant C as DraftService
    participant D as MongoDB

    U->>A: "I had a root canal yesterday..."
    A->>M: prepare_dental_entry
    M->>C: prepareVisit
    C->>D: store draft only
    M-->>A: draft, preview, missing fields, warnings
    A->>U: Reads the preview, asks whether to save
    U->>A: "Yes"
    A->>M: confirm_dental_entry
    M->>C: review: can this draft be saved?
    M-->>U: Toothwallet's own question, shown by the app
    U-->>M: "Save it"
    M->>C: confirm
    C->>D: one transaction
    M-->>A: the saved record
    A->>U: "Saved"
```

### Preparing

`prepare_dental_entry`

| Field | Notes |
|---|---|
| `familyMemberId` or `memberName` | Needed before saving. At most one, see below |
| `visitDate` | Needed before saving. The agent turns "yesterday" into a date |
| `clinicId`, `clinicName` or `newClinic` | At most one, see below |
| `dentist` | `{ name, specialty? }` |
| `treatments` | `[{ type, description?, toothNumbers?, toothSystem? }]`. An unknown tooth is left out. `other` needs a description |
| `notes` | |
| `expenses` | Up to 10: `[{ amount, currency, category, paymentDate?, description? }]`. The date defaults to `visitDate` |
| `replacesDraftId` | Cancels an earlier draft that this one corrects |

`prepare_expense_entry` takes `amount`, `currency`, `category` and `paymentDate` and `familyMemberId` or `memberName` (all needed before saving), and optionally `description`, `visitId`, or `clinicId` or `clinicName`, and `replacesDraftId`.

`prepare_clinic` takes `name` (needed), `address`, `phone`, `notes` and `replacesDraftId`.

**Missing is not wrong.** The published schemas mark no field as required, so an agent is never pushed to invent one. `null` and empty text count as missing.

| Input | Result |
|---|---|
| A needed field is missing | A draft that lists it in `missingFields` and cannot be confirmed |
| A value is wrong: tooth 19, `"300-350"`, a future date | `VALIDATION_ERROR`, and no draft |

**The person is never guessed.** `memberName` finds an active member by first or full name, ignoring case and spaces. Without a name, only a family with one active member leaves no doubt. Otherwise `familyMemberId` is missing, and the warning `MEMBER_UNCLEAR` or `MEMBER_NOT_FOUND` lists everyone. An expense of a visit always belongs to the visit's member. Members can only be added in the web app.

**Clinics are never invented.** `clinicName` only finds an existing clinic, ignoring case, spaces and punctuation. Without exactly one match, `clinicId` is listed as missing and a warning names similar clinics. Only `newClinic` or `prepare_clinic` create one, and the preview then says `"isNew": true`.

### Example

`prepare_dental_entry`:

```json
{
  "visitDate": "2026-12-22",
  "clinicName": "Example Dental Clinic",
  "treatments": [{ "type": "Root canal", "toothNumbers": [26], "toothSystem": "FDI" }],
  "notes": "Patient-reported information"
}
```

If the clinic exists, the answer is:

```json
{
  "draftId": "6b2ba72c24e9fdfd6a1c47f6",
  "status": "pending",
  "expiresAt": "2026-12-23T11:49:16.500Z",
  "missingFields": [],
  "warnings": [],
  "preview": {
    "type": "visit",
    "member": { "id": "6b2ba729e1cbc2d80588bb01", "name": "Ann Novak" },
    "visitDate": "2026-12-22",
    "clinic": { "id": "6b2ba729e1cbc2d80588bb4e", "name": "Example Dental Clinic", "isNew": false },
    "dentist": null,
    "treatments": [
      { "type": "root_canal", "description": null, "teeth": [{ "toothNumber": 26, "name": "upper left first molar" }] }
    ],
    "notes": "Patient-reported information",
    "expenses": []
  },
  "nextStep": "Nothing is saved yet. Tell the user what the preview contains, including every warning, and ask whether to save it. Call confirm_dental_entry only after a clear yes."
}
```

If it does not, these two fields differ, and the draft cannot be confirmed:

```json
{
  "missingFields": ["clinicId"],
  "warnings": [
    {
      "code": "CLINIC_NOT_FOUND",
      "message": "There is no clinic with this name. Ask the user whether one of the related clinics is meant, whether it is a new clinic, or whether to leave the clinic out.",
      "related": []
    }
  ]
}
```

`prepare_expense_entry`:

```json
{
  "amount": "250.00",
  "currency": "USD",
  "category": "Root canal",
  "paymentDate": "2026-12-22",
  "description": "Root canal treatment"
}
```

`confirm_expense_entry` with `{ "draftId": "..." }`, after the user agreed:

```json
{
  "draftId": "6b2ba72ae1cbc2d80588bb5c",
  "status": "confirmed",
  "alreadyConfirmed": false,
  "visit": null,
  "expense": {
    "id": "6b2ba729e1cbc2d80588bb52",
    "paymentDate": "2026-12-22",
    "amount": "250.00",
    "currency": "USD",
    "category": "root_canal",
    "description": "Root canal treatment",
    "visit": null,
    "clinic": null
  },
  "clinic": null
}
```

### Warnings

Warnings never block a draft. The agent must pass them on. `related` lists the existing records.

| Code | Raised when |
|---|---|
| `MEMBER_UNCLEAR` | Nobody was named and there are several active members, or several have the name |
| `MEMBER_NOT_FOUND` | No active member has the given `memberName` |
| `CLINIC_NOT_FOUND` | No clinic has the given `clinicName` |
| `CLINIC_AMBIGUOUS` | Several clinics have it |
| `SIMILAR_CLINIC` | A new clinic has the name of an existing one |
| `NO_TREATMENTS` | A visit has no treatment |
| `POSSIBLE_DUPLICATE_VISIT` | A visit of the same person on the same date is saved |
| `POSSIBLE_DUPLICATE_EXPENSE` | An expense of the same person with the same date, amount and currency is saved |

### Confirming

The confirm tools take only a `draftId`, so nothing can change between preview and saving.

1. Check the draft: it exists, is of the right kind, is pending, has not expired and is complete. If not, the user is not asked.
2. Ask the user, see [section 6](#6-who-confirms).
3. Mark the draft `confirmed`, in one step that requires all conditions of 1 again.
4. Create the clinic, the visit and the expenses through the services of the web app, which check every rule again.
5. Store the IDs of the new records on the draft, and the log entries.

Steps 3 to 5 share one transaction. If anything fails, nothing is saved and the draft stays `pending`.

| Situation | Outcome |
|---|---|
| Confirmed before | The saved record, with `alreadyConfirmed: true`. The user is not asked again |
| Two calls at the same time | One saves. The other returns the same record |
| Unknown, or already removed | `DRAFT_NOT_FOUND` |
| Older than 1 hour | `DRAFT_EXPIRED` |
| Cancelled or replaced | `DRAFT_CANCELLED` |
| Fields are missing | `DRAFT_INCOMPLETE`, naming them |
| Draft of another kind | `DRAFT_TYPE_MISMATCH` |
| Clinic or visit deleted since the preview | `REFERENCE_NOT_FOUND` |

A confirmed or cancelled draft is kept for 24 hours, so repeating a call gives the same answer.

### Cancelling and correcting

`cancel_dental_entry` succeeds when repeated, and for an expired draft. A saved record returns `DRAFT_ALREADY_CONFIRMED`.

Drafts never change. To correct one, the agent prepares it again in full with `replacesDraftId`. The old draft becomes `cancelled`, so an outdated preview can never be saved.

## 6. Who confirms

A model that calls a confirm tool only claims that the user agreed. Toothwallet does not rely on that. The setting `MCP_CONFIRMATION` decides what happens:

| Value | Behavior |
|---|---|
| `toothwallet` (default) | The server asks the user through the app, with **MCP elicitation**. The app shows the content of the draft and a choice between "Save it" and "Do not save". Only "Save it" saves |
| `agent` | The server does not ask. It relies on the agent's question and on the app's own approval prompt for tools |

With the default, the answer comes from the app and not from the model, and no tool argument can replace it. The question is tied to its draft by a signed token, so an answer cannot be used for another draft.

| Answer | Outcome |
|---|---|
| "Do not save", or declined | `CONFIRMATION_DECLINED`. The draft stays pending, so it can be corrected |
| Closed or timed out | `CONFIRMATION_UNANSWERED`. The draft stays pending |
| The app cannot show questions | `CONFIRMATION_UNAVAILABLE`. Nothing is saved |

**What this does not guarantee.** An app could answer the question without showing it, or could be set up to do so. With `agent`, an agent that ignores its instructions, in an app that never asks, can save by itself. In both cases it can only add records, which are marked "Added by AI agent" and can be deleted in the web app.

## 7. Errors

Failures return `isError: true` with the same format for every tool, as `structuredContent` and as text:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "One or more fields are invalid.",
  "errors": [
    { "path": "treatments.0.toothNumbers.0", "code": "INVALID_TOOTH", "message": "Not a tooth in FDI notation." }
  ]
}
```

The codes are listed in [API_SPEC.md](API_SPEC.md#error-codes). Wrong input is reported in this format too, because the tools check it themselves and not the SDK. Two errors come from the SDK instead: an unknown tool, and a question whose signed token is invalid, for example because the server was restarted in between.

If MongoDB is unavailable, the server still starts, and tools return `INTERNAL_ERROR` with "The Toothwallet database is not running."

## 8. Running it

See the [README](../README.md#mcp-server) for the configuration of an app and for trying the tools by hand.

- stdout carries protocol messages only. Logs go to stderr: the tool, the outcome and the time, never arguments or results.
- The server closes its database connection when the app disconnects.
- Every prepare, confirm and cancel is recorded in `agent_audit_logs`, without contents.

## 9. Privacy and security

- **Data leaves the computer through the agent.** The server is local, but the app normally sends tool results to an AI provider.
- **Never expose this server on a network.** It has no authentication. Remote access requires OAuth and is outside the MVP.
- **Stored text may contain instructions.** A treatment plan pasted into notes could include text aimed at an agent. The limited tools and the confirmation restrict the possible damage.

## 10. Tests

| File | Covers |
|---|---|
| `apps/mcp/src/mcp.test.ts` | The built server as a real process over STDIO, with the SDK client: every read tool, both protocol generations, the user's possible answers, errors, a missing database, clean stdout, no contents in logs |
| `apps/mcp/src/drafts.test.ts` | `DraftService` with a real MongoDB: missing and wrong fields, clinics, warnings, expiry, repeated and simultaneous confirmation, rollback, cancelling, correcting, the log |
| `apps/mcp/src/voice-flow.test.ts` | Replays every call of the example conversations in [VOICE_AGENT_FLOW.md](VOICE_AGENT_FLOW.md#3-example-conversations) and compares the results; checks the agent instructions |

Tested by hand with MCP Inspector 2.20, including the question to the user. **Not tested yet with any AI application.** Whether an app can show the question depends on that app and its version; the [README](../README.md#confirming) lists what is known.
