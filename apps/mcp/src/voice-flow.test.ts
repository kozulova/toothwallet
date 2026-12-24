import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Database } from '@toothwallet/database';
import { DOMAIN_ERROR_CODES, DRAFT_ERROR_CODES } from '@toothwallet/domain';
import { ERROR_CODES } from '@toothwallet/shared';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CONFIRMATION_ERROR_CODES } from './ask-user.js';
import { INSTRUCTIONS } from './instructions.js';

// An agent is not needed here: the documented conversations contain the calls that a good agent
// makes. Replaying them proves that the documentation and the server agree.

const FAMILY = '000000000000000000000001';
const SERVER = fileURLToPath(new URL('../dist/main.js', import.meta.url));
const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

interface Step {
  tool: string;
  input: Record<string, unknown>;
  result: unknown;
}

/** Reads the calls and results of every conversation in docs/VOICE_AGENT_FLOW.md. */
function readConversations(): { title: string; steps: Step[] }[] {
  const [, examples = ''] = read('docs/VOICE_AGENT_FLOW.md').split(/^## 3\. .*$/m);
  const [section = ''] = examples.split(/^## /m);
  return section
    .split(/^### /m)
    .slice(1)
    .map((conversation) => ({
      title: conversation.split('\n')[0] ?? '',
      steps: [
        ...conversation.matchAll(
          /\*\*Call\*\* `(\w+)`\s+```json\n(.*?)```.*?\*\*Result\*\*\s+```json\n(.*?)```/gs,
        ),
      ].map(([, tool = '', input = '', result = '']) => ({
        tool,
        input: JSON.parse(input) as Step['input'],
        result: JSON.parse(result) as unknown,
      })),
    }));
}

/** Values written as "<name>": stored where they appear first, and expected to be equal later. */
const known = new Map<string, unknown>();
const isPlaceholder = (value: unknown): value is string =>
  typeof value === 'string' && /^<.+>$/.test(value);

function fillIn(value: unknown): unknown {
  if (isPlaceholder(value)) {
    expect(known.has(value), `${value} is used before it appears in a result`).toBe(true);
    return known.get(value);
  }
  if (Array.isArray(value)) return value.map(fillIn);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillIn(item)]));
}

/** Results in the document are shortened: fields can be missing, items of a list cannot. */
function compare(actual: unknown, documented: unknown, path: string): void {
  if (isPlaceholder(documented)) {
    if (!known.has(documented)) known.set(documented, actual);
    expect(actual, path).toMatch(/^[0-9a-f]{24}$/);
    expect(actual, path).toBe(known.get(documented));
  } else if (Array.isArray(documented)) {
    expect(actual, path).toHaveLength(documented.length);
    documented.forEach((item, index) =>
      compare((actual as unknown[])[index], item, `${path}.${index}`),
    );
  } else if (typeof documented === 'object' && documented !== null) {
    expect(actual, path).toBeTypeOf('object');
    for (const [key, item] of Object.entries(documented)) {
      compare((actual as Record<string, unknown>)[key], item, `${path}.${key}`);
    }
  } else {
    expect(actual, path).toEqual(documented);
  }
}

describe('voice workflow', () => {
  let replicaSet: MongoMemoryReplSet;
  let database: Database;
  let client: Client;
  let questions = 0;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replicaSet.getUri('toothwallet-voice');
    database = new Database({ uri });
    await database.open();
    await database.syncIndexes();
    await database.ownProfile(FAMILY);
    await database.repositories.clinics.create(FAMILY, { name: 'SmileClinic', source: 'web' });

    client = new Client(
      { name: 'toothwallet-test', version: '1.0.0' },
      { capabilities: { elicitation: { form: {} } }, versionNegotiation: { mode: 'auto' } },
    );
    client.setRequestHandler('elicitation/create', () => {
      questions += 1;
      return { action: 'accept', content: { decision: 'Save it' } };
    });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [SERVER],
        // A time zone where the date is often another one than in UTC.
        env: { MONGODB_URI: uri, TZ: 'Pacific/Kiritimati' },
        stderr: 'ignore',
      }),
    );
    await vi.waitFor(async () => {
      expect(await call('get_status')).toMatchObject({ database: 'up' });
    }, 10_000);
  });
  afterAll(async () => {
    await client?.close();
    await database?.close();
    await replicaSet?.stop();
  });

  const call = async (name: string, input: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: input })).structuredContent;

  async function savedRecords(): Promise<number> {
    const { Clinic, DentalVisit, Expense } = database.models;
    return (
      (await Clinic.countDocuments()) +
      (await DentalVisit.countDocuments()) +
      (await Expense.countDocuments())
    );
  }

  const conversations = readConversations();

  it('has a conversation for every documented scenario', () => {
    expect(conversations.map(({ title }) => title[0])).toEqual([...'ABCDEFGHIJ']);
    const documentedCalls = read('docs/VOICE_AGENT_FLOW.md').match(/^\*\*Call\*\*/gm) ?? [];
    const replayedCalls = conversations.flatMap(({ steps }) => steps);
    expect(replayedCalls).toHaveLength(documentedCalls.length);
    expect(replayedCalls.length).toBeGreaterThan(20);
  });

  it.each(conversations)('conversation $title', async ({ title, steps }) => {
    if (title.startsWith('J')) {
      await database.repositories.familyMembers.create(FAMILY, {
        firstName: 'Tom',
        relationship: 'child',
      });
    }
    for (const [index, { tool, input, result }] of steps.entries()) {
      const before = await savedRecords();
      const asked = questions;

      const answer = await call(tool, fillIn(input) as Step['input']);

      compare(answer, result, `step ${index + 1}, ${tool}`);
      const hasSaved = (await savedRecords()) > before;
      const isConfirmed = (answer as { status?: string }).status === 'confirmed';
      expect(hasSaved, 'only a confirmed draft is saved').toBe(isConfirmed);
      expect(questions - asked, 'the user is asked once for each saved draft').toBe(
        isConfirmed ? 1 : 0,
      );
    }
  });

  it("tells the date on the user's computer, not in UTC", async () => {
    const timeZone = 'Pacific/Kiritimati';
    const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

    expect(await call('get_status')).toMatchObject({ today, timeZone });
  });

  describe('agent instructions', () => {
    it('reach the agent when it connects', () => {
      expect(client.getInstructions()).toBe(INSTRUCTIONS);
    });

    it('are the same in the document, and short enough for every app', () => {
      expect(read('docs/TOOTHWALLET_AGENT_INSTRUCTIONS.md')).toContain(
        `\`\`\`text\n${INSTRUCTIONS}\n\`\`\``,
      );
      expect(INSTRUCTIONS.length).toBeLessThanOrEqual(4_096);
    });

    it('name only tools and errors that exist', async () => {
      const tools = (await client.listTools()).tools.map(({ name }) => name);
      const mentionedTools = INSTRUCTIONS.match(/\b(get|list|prepare|confirm|cancel)_\w+/g) ?? [];
      expect(tools).toEqual(expect.arrayContaining(mentionedTools));

      const codes: string[] = [
        ...ERROR_CODES,
        ...DOMAIN_ERROR_CODES,
        ...DRAFT_ERROR_CODES,
        ...CONFIRMATION_ERROR_CODES,
      ];
      const mentionedCodes = INSTRUCTIONS.match(/\b[A-Z]+_[A-Z_]+\b/g) ?? [];
      expect(mentionedCodes.length).toBeGreaterThan(5);
      expect(codes).toEqual(expect.arrayContaining(mentionedCodes));
    });
  });
});
