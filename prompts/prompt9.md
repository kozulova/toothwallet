# PROMPT 9 — TOOTHWALLET VOICE AGENT WORKFLOW

Act as a Senior AI Engineer.

Design and implement the voice-agent interaction workflow for Toothwallet.

Read:

- docs/MCP_SPEC.md
- docs/VOICE_AGENT_FLOW.md
- docs/DATA_MODEL.md

## 1. Architecture

Toothwallet does not perform speech recognition.

The external AI agent is responsible for:

- Receiving voice input.
- Speech-to-text.
- Natural language understanding.
- Extracting structured fields.
- Asking clarification questions.
- Presenting drafts.
- Calling MCP tools.

Toothwallet is responsible for:

- Validating structured data.
- Preparing drafts.
- Saving confirmed records.
- Returning structured responses.

Keep the integration independent of any single AI provider.

## 2. Example voice scenarios

Scenario A:

"I had a tooth extraction today on tooth 26. I paid 250 dollars."

Extract:

- Treatment: Extraction.
- Tooth number: 26.
- Amount: 250.00.
- Currency: USD.
- Visit date.
- Payment date.

Resolve "today" using the agent's current date and user's timezone.

Do not assume the agent's server timezone is the user's timezone.

Scenario B:

"I paid around 300, maybe 350 dollars."

Expected behavior:
Ask for the exact amount.

Scenario C:

"I had a root canal but I don't remember which tooth."

Expected behavior:

- Treatment: Root canal.
- Tooth: unknown.
- Allow the record without a tooth number.
- Do not infer the tooth.

Scenario D:

"I visited my dentist yesterday."

Expected behavior:

- Resolve the date correctly.
- Ask what treatment was performed if not provided.
- Do not invent clinic or payment information.

## 3. Agent interaction contract

For every write operation:

1. Understand the user's request.
2. Extract available information.
3. Call the relevant prepare\_\* tool.
4. Inspect the server validation response.
5. Ask about ambiguous or missing required information.
6. Present a clear summary.
7. Ask for explicit confirmation.
8. Call confirm\_\* only after confirmation.
9. Report success only after the MCP server returns success.

## 4. Reusable agent instructions

Create a reusable instruction prompt for an AI agent connected to Toothwallet.

The instructions must explain:

- How to read dental history.
- How to retrieve expenses.
- How to add visits.
- How to add expenses.
- How to resolve relative dates.
- How to handle currencies.
- How to handle unknown tooth numbers.
- How to ask clarification questions.
- How to obtain confirmation.
- How to handle MCP errors.

## 5. Deliverables

Create:

- docs/VOICE_AGENT_FLOW.md
- docs/TOOTHWALLET_AGENT_INSTRUCTIONS.md
- Example conversations.
- Example MCP payloads.
- Example MCP responses.
- Automated tests for the workflows.

Do not implement a custom speech recognition service.

Do not add an LLM API dependency to Toothwallet.

Keep the voice workflow provider-independent.
