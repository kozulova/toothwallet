# PROMPT 8 — TOOTHWALLET LOCAL MCP SERVER

Act as a Senior AI Engineer and Backend Engineer.

Implement the Toothwallet MCP server.

Read:

- CLAUDE.md
- docs/MCP_SPEC.md
- docs/ARCHITECTURE.md
- docs/VOICE_AGENT_FLOW.md

## 1. Architecture

Create the MCP server in:

apps/mcp/

Use the official Model Context Protocol TypeScript SDK.

Before implementation:

- Check the current official MCP documentation.
- Check current SDK package names and APIs.
- Use supported SDK APIs.
- Avoid outdated examples.

Initial transport:
STDIO.

This is a local learning implementation.

Do not implement OAuth or remote HTTP authorization.

Do not expose the unauthenticated server to the public internet.

## 2. Shared application logic

MCP tools must reuse existing application services.

Do not:

- Access MongoDB directly from MCP tool handlers.
- Duplicate validation logic.
- Duplicate business rules.
- Implement a separate data model.

The REST API and MCP must use the same application layer.

## 3. Read tools

Implement:

1. get_dental_profile
2. list_dental_visits
3. get_dental_visit
4. list_expenses
5. get_expense_summary
6. list_clinics
7. get_tooth_history

All tools must:

- Validate inputs.
- Return structured content.
- Handle missing records.
- Return concise results.
- Use consistent error handling.

## 4. Write tools

Implement:

1. prepare_dental_entry
2. confirm_dental_entry
3. cancel_dental_entry
4. prepare_expense_entry
5. confirm_expense_entry
6. prepare_clinic

Do not expose unrestricted database CRUD operations.

## 5. Two-phase write workflow

All AI-initiated writes must follow this workflow:

1. Agent calls prepare\_\*.
2. Server validates the payload.
3. Server creates a temporary draft.
4. Server returns the draft and validation results.
5. Agent presents the draft to the user.
6. User explicitly confirms.
7. Agent calls confirm\_\*.
8. Server saves the record.
9. Server returns the saved record.

The server must not trust a model's claim that the user confirmed.

Confirmation must be represented by an explicit user interaction in the agent workflow.

Validate:

- Draft ID.
- Draft status.
- Operation type.
- Expiration.
- Payload.
- Confirmation state.

Prevent duplicate confirmation.

Use idempotent confirmation logic.

## 6. Example dental entry

{
"visitDate": "2026-12-22",
"clinicName": "Example Dental Clinic",
"treatments": [
{
"type": "Root canal",
"toothNumbers": [26],
"toothSystem": "FDI"
}
],
"notes": "Patient-reported information"
}

## 7. Example expense entry

{
"amount": "250.00",
"currency": "USD",
"category": "Root canal",
"paymentDate": "2026-12-22",
"description": "Root canal treatment"
}

Use decimal-safe monetary handling.

## 8. Error and ambiguity handling

If the user says:

"I paid around 300, maybe 350 dollars."

Do not choose an amount.

Ask for clarification.

If the user says:

"I had a root canal but don't remember which tooth."

Allow the tooth number to remain empty.

Do not invent missing information.

If the clinic is unknown, do not create a fictional clinic.

## 9. Local development

Provide:

- MCP server startup instructions.
- STDIO configuration example.
- Example MCP client configuration.
- Manual testing instructions.
- Example tool calls and responses.

Do not claim integration with a specific AI client until tested.

## 10. Tests

Test:

- Read tools.
- Write preparation.
- Confirmation.
- Cancellation.
- Invalid payloads.
- Expired drafts.
- Duplicate confirmation.
- Missing fields.
- Error responses.

Update docs/MCP_SPEC.md with the actual implementation.

Run tests and fix errors.
