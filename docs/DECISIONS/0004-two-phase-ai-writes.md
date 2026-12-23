# ADR 0004: Two-phase AI write workflow

**Status:** Proposed · **Date:** 2026-12-22

## Context

Agents turn speech or casual text into dental and financial records. Mistakes are likely: "fifteen" heard as "fifty", the wrong tooth, a guessed currency. The user must see what will be saved and agree to it. Agents may also repeat calls after a timeout.

## Decision

Every AI write has two steps:

1. **Prepare.** `prepare_dental_entry`, `prepare_expense_entry` or `prepare_clinic` validates the input, stores a draft and returns a preview with missing fields and warnings. No dental or expense record changes.
2. **Confirm.** `confirm_dental_entry` or `confirm_expense_entry` takes only a `draftId`. The server **asks the user itself**, through MCP elicitation, and then saves the draft in one transaction.

Supporting rules:

- The server never treats a tool argument as consent. If the app cannot show the question, nothing is saved.
- The user can choose otherwise with `MCP_CONFIRMATION=agent`. The server then relies on the agent and on the app's approval prompt.
- Drafts are immutable. A correction creates a new draft and cancels the old one.
- Pending drafts expire after 1 hour.
- Repeating a confirmation returns the original result, without asking again.
- A visit draft can include its expenses and a new clinic, so one confirmation covers one event.
- Drafts are stored in MongoDB, not in memory, because apps restart STDIO servers freely.
- Agents cannot edit or delete records.

## Alternatives

- **One write tool with `confirmed: true`.** The agent can set it immediately, without any preview.
- **Relying on the agent and the app's approval prompt.** Works in every app, including hands-free voice use. But apps show raw tool input at best, and many allow "always approve". Available as a setting, not as the default.
- **Falling back to that silently** when an app cannot ask. The protection would then disappear without the user knowing.
- **Approval in the web app.** Reliable, but it requires the web app to be open and interrupts the conversation.
- **Returning the full data for the agent to resend.** No stored drafts, but the saved data could differ from the preview.

## Consequences

- The saved record always equals the preview, exactly once.
- By default, saving needs an answer that the model cannot give. An app that answers for its user could still defeat this. The damage is limited to extra records, marked `source: "mcp"`, that can be deleted in the web app.
- The agent asks first and the app asks once more. For voice use this can mean a look at the screen, unless the user chooses `agent`.
- Apps without elicitation can read and prepare but not save, until the user changes the setting.
- One more collection and a state machine need testing.
