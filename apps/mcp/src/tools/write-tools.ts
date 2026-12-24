import type { McpServer, ServerContext } from '@modelcontextprotocol/server';
import type { RequestContext, Services } from '@toothwallet/application';
import type { McpEnv } from '@toothwallet/config';
import type { DraftOperation } from '@toothwallet/domain';
import {
  type DraftDto,
  draftSchema,
  idSchema,
  prepareClinicSchema,
  prepareExpenseSchema,
  prepareVisitSchema,
} from '@toothwallet/shared';
import * as z from 'zod';

import { askUser } from '../ask-user.js';
import type { ToolRegistry } from '../tool-registry.js';
import { confirmedView, toConfirmedView } from '../views.js';

const PREPARE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false };
const CONFIRM = { readOnlyHint: false, destructiveHint: false, idempotentHint: true };
const CANCEL = { readOnlyHint: false, destructiveHint: true, idempotentHint: true };

const SAVES_NOTHING =
  'Saves nothing yet: it returns a draft with a preview, missing fields and warnings. Leave out ' +
  'everything the user did not say, and never guess.';

const draftId = idSchema.describe('From the prepare tool');
const preparedView = draftSchema.extend({
  nextStep: z.string().describe('What to do now'),
});

export function registerWriteTools(
  tools: ToolRegistry,
  server: McpServer,
  { drafts }: Services,
  context: RequestContext,
  confirmation: McpEnv['MCP_CONFIRMATION'],
): void {
  tools.addPrepare({
    name: 'prepare_dental_entry',
    title: 'Prepare a dental visit',
    description:
      `Prepares a past dental visit, with its treatments and payments if there are any. ${SAVES_NOTHING} ` +
      'To be saved it needs a visitDate, the family member who was treated, and a type for every treatment. If the tooth is unknown, leave out toothNumbers. If an amount is not exact, ask for it first.',
    input: prepareVisitSchema,
    output: preparedView,
    annotations: PREPARE,
    run: async (input) =>
      withNextStep(
        await drafts.prepareVisit(context, input),
        'prepare_dental_entry',
        'confirm_dental_entry',
      ),
  });

  tools.addPrepare({
    name: 'prepare_expense_entry',
    title: 'Prepare an expense',
    description:
      `Prepares one dental expense. ${SAVES_NOTHING} To be saved it needs amount, currency, category, paymentDate and the family member it was for. The amount is text, such as "250.00", and ` +
      'must be exact. For the payments of a visit that is not saved yet, use prepare_dental_entry.',
    input: prepareExpenseSchema,
    output: preparedView,
    annotations: PREPARE,
    run: async (input) =>
      withNextStep(
        await drafts.prepareExpense(context, input),
        'prepare_expense_entry',
        'confirm_expense_entry',
      ),
  });

  tools.addPrepare({
    name: 'prepare_clinic',
    title: 'Prepare a clinic',
    description:
      `Prepares a new clinic, only if the user says that it is new. ${SAVES_NOTHING} To save a ` +
      'visit at a new clinic in one step, use newClinic in prepare_dental_entry instead.',
    input: prepareClinicSchema,
    output: preparedView,
    annotations: PREPARE,
    run: async (input) =>
      withNextStep(
        await drafts.prepareClinic(context, input),
        'prepare_clinic',
        'confirm_dental_entry',
      ),
  });

  async function confirm(
    id: string,
    operations: readonly DraftOperation[],
    request: ServerContext,
  ) {
    // Fails before asking if the draft cannot be saved anyway.
    const draft = await drafts.review(context, id, operations);
    if ('alreadyConfirmed' in draft) return toConfirmedView(draft);

    const question = confirmation === 'toothwallet' ? await askUser(server, request, draft) : null;
    return question ?? toConfirmedView(await drafts.confirm(context, id, operations));
  }

  const ONLY_AFTER_YES =
    'Call it only after the user has heard the preview and clearly said yes. Toothwallet may ask ' +
    'the user once more itself. Repeating the call never saves twice.';

  tools.add({
    name: 'confirm_dental_entry',
    title: 'Save a prepared visit or clinic',
    description:
      'Saves a draft from prepare_dental_entry or prepare_clinic and returns the saved record. ' +
      ONLY_AFTER_YES,
    input: z.strictObject({ draftId }),
    output: confirmedView,
    annotations: CONFIRM,
    run: ({ draftId: id }, request) => confirm(id, ['create_visit', 'create_clinic'], request),
  });

  tools.add({
    name: 'confirm_expense_entry',
    title: 'Save a prepared expense',
    description: `Saves a draft from prepare_expense_entry and returns the saved record. ${ONLY_AFTER_YES}`,
    input: z.strictObject({ draftId }),
    output: confirmedView,
    annotations: CONFIRM,
    run: ({ draftId: id }, request) => confirm(id, ['create_expense'], request),
  });

  tools.add({
    name: 'cancel_dental_entry',
    title: 'Cancel a prepared entry',
    description:
      'Cancels a draft from any prepare tool, for example when the user changes their mind. ' +
      'Saved records are not affected. Cancelling twice is fine.',
    input: z.strictObject({ draftId }),
    output: z.object({ draftId: idSchema, status: z.literal('cancelled') }),
    annotations: CANCEL,
    run: async ({ draftId: id }) => {
      await drafts.cancel(context, id);
      return { draftId: id, status: 'cancelled' as const };
    },
  });
}

function withNextStep(draft: DraftDto, prepareTool: string, confirmTool: string) {
  const nextStep =
    draft.missingFields.length > 0
      ? `Nothing is saved, and this draft cannot be confirmed. Ask the user for the missing ` +
        `fields. Then call ${prepareTool} again with everything and replacesDraftId.`
      : `Nothing is saved yet. Tell the user what the preview contains, including every warning, ` +
        `and ask whether to save it. Call ${confirmTool} only after a clear yes.`;
  return { ...draft, nextStep };
}
