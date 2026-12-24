# ADR 0007: One user manages one family

**Status:** Accepted, in progress · **Date:** 2026-12-23

## Context

Dental records of a family are usually kept by one person: their own, a spouse's, those of children or parents. Today every record belongs to an `ownerId`, and Toothwallet does not know who was treated.

## Decision

1. A user owns exactly one family. The family owns all data.
2. Family members are profiles without access. The owner has one too, with the relationship `self`.
3. **`familyId` replaces `ownerId`** on every record. There is one boundary, checked the same way everywhere.
4. Visits, expenses and files also have a `familyMemberId`. Clinics are shared by the family.
5. The API finds the family through the signed-in user and never accepts a family ID.
6. Removing a member archives it. It can be restored.
7. Tooth chart, tooth history and export always concern one member.
8. The existing `LOCAL_OWNER_ID` becomes the ID of the first family. No record needs a new value, only a new field name.

9. **Baby teeth are added**, as a step of its own directly after the records have a member. Without them, a filling in a child's tooth 55 could not be recorded. FDI has 20 primary teeth: 51–55, 61–65, 71–75 and 81–85.
10. **Appointments are left out.** Toothwallet records only what has happened.

## Alternatives

- **Keep `ownerId` and add `familyId`.** Two fields that always agree, until a mistake makes them disagree. Then it is unclear which one protects the data.
- **Keep the name `ownerId` and store the family's ID in it.** No migration, but a misleading name in every query.
- **No family, only members of a user.** One collection less. But the family has a name, and several managers would later require moving all data.
- **Family ID inside the access token.** Saves one small query per request, but tokens would need to change with the family. The query uses a unique index.
- **An account for each member.** Not wanted: only the owner uses the application.
- **Storing the member only on the visit** and leaving it out on linked expenses, as with the clinic. No copies, but every total per member would need a join.

## Consequences

- Almost every repository, index and test changes once, when `ownerId` is renamed. The change is mechanical, and the compiler finds every place.
- Existing data needed a migration, with a backup before it: `pnpm db:migrate`.
- The member on linked expenses and files is a copy that must change together with the visit. This happens in one transaction and is tested.
- MCP tools and the agent's instructions must learn about members, or agents could no longer add records.
- Someone who signs in with another Google account gets another family. A spouse cannot open the shared one.
- Toothwallet will hold health data of children, which many countries protect specially. This matters before any hosting.
