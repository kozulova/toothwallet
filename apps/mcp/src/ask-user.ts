import { randomBytes } from 'node:crypto';

import {
  acceptedContent,
  CLIENT_CAPABILITIES_META_KEY,
  type ClientCapabilities,
  createRequestStateCodec,
  inputRequired,
  type InputRequiredResult,
  inputResponse,
  type McpServer,
  type ServerContext,
} from '@modelcontextprotocol/server';
import type { DraftDto, DraftPreview, PreviewExpense } from '@toothwallet/shared';
import * as z from 'zod';

export const CONFIRMATION_ERROR_CODES = [
  'CONFIRMATION_UNAVAILABLE',
  'CONFIRMATION_DECLINED',
  'CONFIRMATION_UNANSWERED',
] as const;

/** The user has not agreed, so nothing was saved. */
export class ConfirmationError extends Error {
  override readonly name = 'ConfirmationError';

  constructor(
    readonly code: (typeof CONFIRMATION_ERROR_CODES)[number],
    message: string,
  ) {
    super(message);
  }
}

const QUESTION = 'save';
const VALID_FOR_SECONDS = 60 * 60;

/** A choice instead of a bare "OK", so that agreeing is always a deliberate act. */
const DECISIONS = ['Save it', 'Do not save'] as const;
const answerSchema = z.object({ decision: z.enum(DECISIONS) });
/** Written out, because apps may refuse keywords that a generated schema adds. */
const FORM = {
  type: 'object' as const,
  properties: {
    decision: {
      type: 'string' as const,
      title: 'Save this record in Toothwallet?',
      enum: [...DECISIONS],
    },
  },
  required: ['decision'],
};

interface AskedAbout {
  draftId: string;
}

/**
 * Signs which draft a question was about. The answer comes back in a new call, so this proves that
 * the user saw this draft. Valid for one run of the server.
 */
export const questionState = createRequestStateCodec<AskedAbout>({
  key: randomBytes(32),
  ttlSeconds: VALID_FOR_SECONDS,
});

/**
 * Asks the user through the agent's app, using MCP elicitation. The model takes no part in it: the
 * app shows the question and returns the user's answer. Returns the question to send, or null if
 * the user has agreed. Throws if the user has not.
 */
export async function askUser(
  server: McpServer,
  { mcpReq }: ServerContext,
  draft: DraftDto,
): Promise<InputRequiredResult | null> {
  // Newer clients say with every request what they can do, older ones once when they connect.
  const envelope = mcpReq.envelope as Record<string, unknown> | undefined;
  const capabilities =
    (envelope?.[CLIENT_CAPABILITIES_META_KEY] as ClientCapabilities | undefined) ??
    server.server.getClientCapabilities();
  if (!canShowForms(capabilities)) {
    throw new ConfirmationError(
      'CONFIRMATION_UNAVAILABLE',
      'Nothing was saved. Toothwallet must ask the user itself, and this app cannot show its ' +
        'question. The user can add the record in the Toothwallet web app, or read "Confirming" ' +
        'in the README about other ways.',
    );
  }

  const answer = inputResponse(mcpReq.inputResponses, QUESTION);
  const askedAbout = mcpReq.requestState<AskedAbout>();
  if (answer.kind !== 'elicit' || askedAbout?.draftId !== draft.draftId) {
    return inputRequired({
      inputRequests: {
        [QUESTION]: inputRequired.elicit({
          message: describe(draft),
          requestedSchema: FORM,
        }),
      },
      requestState: await questionState.mint({ draftId: draft.draftId }),
    });
  }
  if (answer.action === 'cancel') {
    throw new ConfirmationError(
      'CONFIRMATION_UNANSWERED',
      'The user has not answered the question, so nothing was saved. Ask whether to try again.',
    );
  }
  const accepted = acceptedContent(mcpReq.inputResponses, QUESTION, answerSchema);
  if (accepted?.decision !== 'Save it') {
    throw new ConfirmationError(
      'CONFIRMATION_DECLINED',
      'The user chose not to save this. Nothing was saved. Ask what should be different.',
    );
  }
  return null;
}

/** An empty "elicitation" stands for forms, which came before links. */
const canShowForms = (capabilities: ClientCapabilities | undefined): boolean =>
  Boolean(
    capabilities?.elicitation && (capabilities.elicitation.form || !capabilities.elicitation.url),
  );

/** Apps show the message as one paragraph and may cut it after 4,000 characters. */
const MAX_MESSAGE = 3_500;
const MAX_TEXT = 200;

function describe({ preview, warnings }: DraftDto): string {
  const lines = [
    ...describePreview(preview),
    ...warnings.map(({ code }) => NOTICES[code]).filter(Boolean),
  ];
  const message = lines.join(' ');
  return message.length > MAX_MESSAGE
    ? `${message.slice(0, MAX_MESSAGE)}… (There is more. Ask the agent for the full draft.)`
    : message;
}

/** The warnings of the draft, addressed to the user. */
const NOTICES: Partial<Record<DraftDto['warnings'][number]['code'], string>> = {
  SIMILAR_CLINIC: 'Note: a clinic with this name already exists.',
  POSSIBLE_DUPLICATE_VISIT: 'Note: a visit on this date is already saved.',
  POSSIBLE_DUPLICATE_EXPENSE:
    'Note: an expense with this date, amount and currency is already saved.',
};

function describePreview(preview: DraftPreview): string[] {
  switch (preview.type) {
    case 'visit':
      return [
        preview.member ? `For ${preview.member.name}.` : '',
        `Visit on ${preview.visitDate}.`,
        preview.clinic
          ? `Clinic: ${preview.clinic.name}${preview.clinic.isNew ? ' (will be created)' : ''}.`
          : 'No clinic.',
        preview.dentist
          ? `Dentist: ${listed(preview.dentist.name, preview.dentist.specialty)}.`
          : '',
        preview.treatments.length > 0
          ? `Treatments: ${preview.treatments.map(describeTreatment).join('; ')}.`
          : 'No treatments.',
        ...preview.expenses.map((expense) => `Expense: ${describeExpense(expense)}.`),
        preview.notes ? `Notes: "${short(preview.notes)}".` : '',
      ].filter(Boolean);
    case 'expense':
      return [
        preview.member ? `For ${preview.member.name}.` : '',
        `Expense: ${describeExpense(preview)}.`,
        preview.visit ? `Belongs to the visit on ${preview.visit.visitDate}.` : '',
        preview.clinic ? `Clinic: ${preview.clinic.name}.` : '',
      ].filter(Boolean);
    case 'clinic':
      return [`New clinic: ${listed(preview.name, preview.address, preview.phone)}.`].concat(
        preview.notes ? `Notes: "${short(preview.notes)}".` : [],
      );
  }
}

type Treatment = Extract<DraftPreview, { type: 'visit' }>['treatments'][number];

function describeTreatment({ type, description, teeth }: Treatment): string {
  const where = teeth.map(({ toothNumber, name }) => `tooth ${toothNumber} (${name})`);
  return listed(readable(type), description && short(description), ...where);
}

const describeExpense = (expense: PreviewExpense): string =>
  listed(
    `${expense.amount} ${expense.currency}`,
    readable(expense.category),
    `paid on ${expense.paymentDate}`,
    expense.description && short(expense.description),
  );

const listed = (...parts: (string | null)[]): string => parts.filter(Boolean).join(', ');
const readable = (code: string | null): string => (code ?? '').replaceAll('_', ' ');
const short = (text: string): string =>
  text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
