# Toothwallet: Product Brief

> Your dental history. Your expenses. Your control.

## What it is

Toothwallet is a personal dental history and expense tracking application. A person records their dental visits, the treatments done on each tooth, what they paid, and the documents they were given. They own that record regardless of how many clinics they visit.

Category: consumer personal health record and expense tracking.

> **Changed since:** Toothwallet is now a dental record for a **family**. One person signs in with Google and manages the records of everyone: their own, a spouse's, children's and others'. Family members have no accounts. See [Family management](ARCHITECTURE.md#14-family-management). The rest of this document describes the first version for a single person, including "Excluded" below.

## The problem

Dental records belong to clinics, not patients. Someone who changes dentist, moves country or combines several clinics ends up with receipts in email, X-rays on a USB stick and no answer to simple questions:

- When was this crown placed, and by whom?
- What has been done to tooth 36 so far?
- How much did I spend on dental care last year?

## Who it is for

| Audience | Main need |
|---|---|
| Adults organizing their dental records | One structured place for visits and documents |
| People who visit multiple clinics | A history that survives changing clinic |
| People tracking treatment costs | Accurate totals per currency and period |
| People maintaining their own dental history | A readable export to keep or show a new dentist |

Initial market: international. Initial language: English, with other languages possible later.

## What it does

1. **Dental history.** Visits with date, clinic, dentist, notes and any number of treatments, each linked to specific teeth (FDI numbering).
2. **Expenses.** Amount, ISO 4217 currency, date and category, optionally linked to a visit. Totals are always shown per currency.
3. **Clinics.** Name, address and phone, linked to visits and expenses.
4. **Documents.** X-rays, receipts, treatment plans, PDFs and images.
5. **Overview.** Totals by currency, counts, recent activity and monthly spending.
6. **PDF export.** A structured dental history.
7. **Personal AI agents.** An agent running on the user's machine can read the history and prepare new records over MCP. It saves only after the user confirms.

## What it is not

- A dental clinic management system
- An appointment booking platform
- A medical diagnosis application
- An AI treatment recommendation application

Toothwallet records what the user says happened. It never interprets X-rays, assesses oral health or suggests treatment. This applies to UI copy, PDF content and MCP tool descriptions alike.

## Product principles

1. **The user's record, the user's words.** Never infer or embellish clinical facts.
2. **Money is exact.** No floating point and no silent currency mixing.
3. **Nothing disappears by surprise.** Deleting one record never deletes another.
4. **AI prepares, the user decides.** Every AI write has a preview and an explicit confirmation.
5. **Local first, not local forever.** The MVP has one local user; business logic does not depend on that.

## MVP scope

This is a learning and portfolio MVP for a single local user.

**Included:** everything under "What it does".

**Excluded:** registration, login, authentication, OAuth, remote MCP authorization, multi-user functionality, family accounts, payment processing, clinic integrations, appointment booking, AI diagnosis, AI X-ray analysis.

**Also not in the MVP** (consequences of the design rather than of the brief):

| Not included | What the user sees instead |
|---|---|
| Currency conversion | Separate totals per currency |
| Refunds and insurance reimbursements | Expenses are gross amounts paid, always above zero |
| Tooth surfaces | Can go in the description. Baby teeth were added later |
| DICOM and HEIC files | PDF, JPEG, PNG and WebP |
| Editing or deleting records through an AI agent | Agents read and create; edits happen in the web app |
| Offline data entry | The PWA is installable but needs the local API running |

## How we will know the MVP works

- A visit with two treatments, one expense and one receipt can be entered in under two minutes.
- "What was done to tooth 36?" is answered in one click, or one question to an agent.
- Totals match a hand calculation exactly, across at least three currencies including one without decimals (JPY).
- An agent can go from a spoken sentence to a saved visit, and nothing is written if the user says no.
- A reviewer can clone the repository and run it with the documented commands.

## Naming

The product name is **Toothwallet**: one word, capital T. In code, use `toothwallet` and the package scope `@toothwallet/*`.

## Related documents

[Requirements](REQUIREMENTS.md) · [Architecture](ARCHITECTURE.md) · [Data model](DATA_MODEL.md) · [API](API_SPEC.md) · [MCP](MCP_SPEC.md) · [Voice agent flow](VOICE_AGENT_FLOW.md) · [UI/UX](UI_UX_SPEC.md) · [Design system](DESIGN_SYSTEM.md) · [User flows](USER_FLOWS.md) · [Roadmap](ROADMAP.md) · [Decisions](DECISIONS/README.md)
