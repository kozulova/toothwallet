# PROMPT 4 — TOOTHWALLET MONGODB DATA LAYER

Implement the MongoDB data layer using Mongoose.

Read:

- CLAUDE.md
- docs/DATA_MODEL.md
- docs/ARCHITECTURE.md

## 1. Collections

Implement:

1. dental_visits
2. expenses
3. clinics
4. attachments
5. agent_drafts
6. agent_audit_logs

A separate user collection is not required for the initial single-user MVP.

Keep the architecture extendable for future user ownership.

## 2. DentalVisit

Fields:

- \_id
- visitDate
- clinicId (optional)
- dentist (optional)
- notes (optional)
- treatments[]
- createdAt
- updatedAt

Each treatment contains:

- type
- description (optional)
- toothNumbers[]
- toothSystem: FDI

Multiple treatments can belong to one visit.

## 3. Expense

Fields:

- \_id
- visitId (optional)
- clinicId (optional)
- amount
- currency
- category
- description (optional)
- paymentDate
- createdAt
- updatedAt

Use MongoDB Decimal128.

Never use JavaScript floating-point arithmetic for monetary calculations.

Each expense must have an ISO 4217 currency code.

Never sum different currencies without explicit conversion.

## 4. Clinic

Fields:

- \_id
- name
- address (optional)
- phone (optional)
- notes (optional)
- createdAt
- updatedAt

## 5. Attachment

Fields:

- \_id
- visitId (optional)
- expenseId (optional)
- fileName
- mimeType
- size
- storageKey
- createdAt

Do not store binary files directly in MongoDB.

## 6. AgentDraft

Fields:

- \_id
- agentConnectionId (optional in local mode)
- operationType
- payload
- status
- missingFields[]
- expiresAt
- createdAt
- updatedAt

Drafts should expire automatically using a TTL index.

## 7. AgentAuditLog

Fields:

- \_id
- action
- resourceType
- resourceId
- timestamp
- operationStatus

Avoid storing unnecessary sensitive medical information.

## 8. Indexes

Create indexes according to query patterns.

Examples:

dental_visits:
{ visitDate: -1 }

expenses:
{ paymentDate: -1 }

expenses:
{ currency: 1, paymentDate: -1 }

expenses:
{ visitId: 1 }

agent_drafts:
TTL index on expiresAt.

## 9. Validation

- Use Mongoose schema validation.
- Validate FDI tooth numbers.
- Validate currency codes.
- Validate expense amounts.
- Use UTC timestamps.
- Use explicit enums where appropriate.
- Avoid unvalidated MongoDB queries.
- Use ObjectId references consistently.

## 10. Implementation

Create:

- Mongoose schemas.
- TypeScript types.
- Repository implementations.
- Database module.
- Seed data.

Keep repositories behind interfaces where useful.

## 11. Tests

Test:

- Schema validation.
- FDI tooth validation.
- Currency validation.
- Decimal128 representation.
- Index definitions.
- TTL configuration.
- Invalid payloads.

Do not implement REST endpoints yet.

Run tests and fix failures.
