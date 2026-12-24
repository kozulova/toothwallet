import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Database, seedSampleData } from '@toothwallet/database';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Runs the built server as a real process, the way an MCP host does.
const SERVER = fileURLToPath(new URL('../dist/main.js', import.meta.url));

type Answer =
  { action: 'accept'; content: { decision: string } } | { action: 'decline' | 'cancel' };

interface Options {
  /** How the user answers Toothwallet's question. Without it, the app cannot show questions. */
  answer?: Answer;
  protocol?: '2026-07-28' | 'older';
  env?: Record<string, string>;
}

const asked: string[] = [];

async function connect(
  mongodbUri: string,
  { answer, protocol = '2026-07-28', env = {} }: Options = {},
): Promise<Client> {
  const client = new Client(
    { name: 'toothwallet-test', version: '1.0.0' },
    {
      capabilities: answer ? { elicitation: { form: {} } } : {},
      versionNegotiation: { mode: protocol === 'older' ? 'legacy' : { pin: protocol } },
    },
  );
  if (answer) {
    client.setRequestHandler('elicitation/create', (request) => {
      asked.push(request.params.message);
      return answer;
    });
  }
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [SERVER],
      env: { MONGODB_URI: mongodbUri, LOG_LEVEL: 'debug', ...env },
      stderr: 'ignore',
    }),
  );
  return client;
}

describe('MCP server over STDIO', () => {
  let replicaSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  });

  afterAll(async () => {
    await replicaSet?.stop();
  });

  it('MCP-1: offers its tools and reports a connected database', async () => {
    const client = await connect(replicaSet.getUri('toothwallet-test'));

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'list_family_members',
      'get_dental_profile',
      'list_dental_visits',
      'get_dental_visit',
      'get_tooth_history',
      'list_expenses',
      'get_expense_summary',
      'list_clinics',
      'prepare_dental_entry',
      'prepare_expense_entry',
      'prepare_clinic',
      'confirm_dental_entry',
      'confirm_expense_entry',
      'cancel_dental_entry',
      'get_status',
    ]);
    for (const tool of tools) {
      expect(tool.outputSchema, tool.name).toBeDefined();
      expect(tool.annotations, tool.name).toMatchObject({ openWorldHint: false });
      const isReadOnly = /^(get|list)_/.test(tool.name);
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(isReadOnly);
    }
    // Agents must be able to leave out what they do not know.
    const prepare = tools.find(({ name }) => name === 'prepare_dental_entry');
    expect(JSON.stringify(prepare?.inputSchema)).not.toMatch(/"required"|"null"/);

    await vi.waitFor(async () => {
      const result = await client.callTool({ name: 'get_status', arguments: {} });
      expect(result.structuredContent).toMatchObject({ status: 'ok', database: 'up' });
    }, 10_000);

    await client.close();
  });

  it('starts and answers without a database', async () => {
    const client = await connect('mongodb://127.0.0.1:1/toothwallet');

    const result = await client.callTool({ name: 'get_status', arguments: {} });
    expect(result.structuredContent).toMatchObject({ status: 'unavailable', database: 'down' });

    const failed = await client.callTool({ name: 'get_dental_profile', arguments: {} });
    expect(failed).toMatchObject({
      isError: true,
      structuredContent: {
        code: 'INTERNAL_ERROR',
        message: expect.stringContaining('database is not running'),
      },
    });

    await client.close();
  });

  describe('with sample data', () => {
    const FAMILY = '000000000000000000000001';
    let uri: string;
    let database: Database;
    let familyMemberId: string;
    const clients: Client[] = [];

    beforeAll(async () => {
      uri = replicaSet.getUri('toothwallet-tools');
      database = new Database({ uri });
      await database.open();
      await database.syncIndexes();
    });
    afterAll(() => database?.close());

    beforeEach(async () => {
      asked.length = 0;
      await database.deleteAllRecords(FAMILY);
      familyMemberId = await database.ownProfile(FAMILY);
      await seedSampleData(
        database.repositories,
        { familyId: FAMILY, familyMemberId },
        new Date('2026-12-20T12:00:00Z'),
      );
    });
    afterEach(async () => {
      for (const client of clients.splice(0)) await client.close();
    });

    /** Calls tools and returns only their content. The text must say the same as the data. */
    async function agent(options?: Options) {
      const client = await connect(uri, options);
      clients.push(client);
      const call = async (name: string, input: object = {}) => {
        const result = await client.callTool({ name, arguments: { ...input } });
        const [text] = result.content as unknown as [{ text: string }];
        expect(JSON.parse(text.text)).toEqual(result.structuredContent);
        expect(text.text).not.toMatch(/familyId|storageKey/);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return { isError: result.isError ?? false, ...(result.structuredContent as any) };
      };
      await vi.waitFor(async () => expect((await call('get_status')).database).toBe('up'), 10_000);
      return call;
    }

    const YES: Answer = { action: 'accept', content: { decision: 'Save it' } };
    const ENTRY = {
      visitDate: '2026-12-22',
      newClinic: { name: 'Example Dental Clinic' },
      treatments: [{ type: 'Root canal', toothNumbers: [26], toothSystem: 'FDI' }],
      notes: 'Patient-reported information',
    };
    const visitCount = async (call: Awaited<ReturnType<typeof agent>>) =>
      (await call('get_dental_profile')).visitCount;

    it('MCP-2: reads profile, visits, teeth, expenses and clinics', async () => {
      const call = await agent();

      const profile = await call('get_dental_profile');
      expect(profile).toMatchObject({ visitCount: 8, clinicCount: 3 });
      expect(profile.totalsByCurrency.map((total: { currency: string }) => total.currency)).toEqual(
        ['EUR', 'JPY', 'USD'],
      );
      expect(profile.treatedTeeth[0]).toMatchObject({ name: 'upper right first molar' });

      const crowns = await call('list_dental_visits', { treatmentType: 'crown', toothNumber: 16 });
      expect(crowns).toMatchObject({ totalItems: 1, page: 1 });
      const [visit] = crowns.items;
      expect(visit.treatments[0].teeth).toEqual([
        { toothNumber: 16, name: 'upper right first molar' },
      ]);
      expect(await call('get_dental_visit', { visitId: visit.id })).toMatchObject({
        id: visit.id,
        notes: 'Avoid hard food for a day',
        expenses: [{ currency: 'USD' }, { currency: 'USD' }],
      });

      const history = await call('get_tooth_history', { toothNumber: 16 });
      expect(history).toMatchObject({ toothNumber: 16, totalItems: 2 });

      expect(await call('list_expenses', { linked: false, pageSize: 1 })).toMatchObject({
        items: [{ visit: null }],
        totalItems: 2,
      });
      expect(await call('get_expense_summary', { currency: 'JPY' })).toMatchObject({
        totalsByCurrency: [{ currency: 'JPY', total: '5500', count: 1 }],
      });
      expect(await call('list_clinics', { search: 'sakura' })).toMatchObject({ totalItems: 1 });
    });

    it('answers wrong input and missing records with documented errors', async () => {
      const call = await agent();

      expect(await call('get_dental_visit', { visitId: 'f'.repeat(24) })).toMatchObject({
        isError: true,
        code: 'NOT_FOUND',
      });
      expect(await call('get_tooth_history', { toothNumber: 19 })).toMatchObject({
        isError: true,
        code: 'VALIDATION_ERROR',
        errors: [{ path: 'toothNumber', code: 'INVALID_TOOTH' }],
      });
      expect(
        await call('list_dental_visits', { from: '2026-02-01', to: '2026-01-01', pageSize: 51 }),
      ).toMatchObject({ isError: true, errors: [{ path: 'pageSize' }, { path: 'to' }] });
      expect(await call('confirm_dental_entry')).toMatchObject({
        errors: [{ path: 'draftId', code: 'REQUIRED' }],
      });
    });

    it.each(['2026-07-28', 'older'] as const)(
      'MCP-4: saves only after the user agreed in the app (protocol %s)',
      async (protocol) => {
        const call = await agent({ answer: YES, protocol });
        const { draftId, nextStep } = await call('prepare_dental_entry', ENTRY);
        expect(nextStep).toContain('confirm_dental_entry');
        expect(await visitCount(call)).toBe(8);

        const saved = await call('confirm_dental_entry', { draftId });

        expect(asked).toEqual([
          'For Me. Visit on 2026-12-22. Clinic: Example Dental Clinic (will be created). ' +
            'Treatments: root canal, tooth 26 (upper left first molar). ' +
            'Notes: "Patient-reported information".',
        ]);
        expect(saved).toMatchObject({
          isError: false,
          alreadyConfirmed: false,
          visit: { visitDate: '2026-12-22', clinic: { name: 'Example Dental Clinic' } },
        });
        expect(await visitCount(call)).toBe(9);

        // Repeating it neither asks nor saves again.
        expect(await call('confirm_dental_entry', { draftId })).toMatchObject({
          alreadyConfirmed: true,
          visit: { id: saved.visit.id },
        });
        expect(asked).toHaveLength(1);
        expect(await visitCount(call)).toBe(9);
      },
    );

    it.each<[string, Answer, string]>([
      [
        'chooses not to save',
        { action: 'accept', content: { decision: 'Do not save' } },
        'CONFIRMATION_DECLINED',
      ],
      ['declines', { action: 'decline' }, 'CONFIRMATION_DECLINED'],
      ['closes the question', { action: 'cancel' }, 'CONFIRMATION_UNANSWERED'],
    ])('MCP-4: saves nothing if the user %s', async (_, answer, code) => {
      const call = await agent({ answer });
      const { draftId } = await call('prepare_dental_entry', ENTRY);

      expect(await call('confirm_dental_entry', { draftId })).toMatchObject({
        isError: true,
        code,
      });
      expect(asked).toHaveLength(1);
      expect(await visitCount(call)).toBe(8);
    });

    it('MCP-4: does not trust the agent if the app cannot ask the user', async () => {
      const call = await agent();
      const { draftId } = await call('prepare_dental_entry', ENTRY);

      expect(await call('confirm_dental_entry', { draftId })).toMatchObject({
        isError: true,
        code: 'CONFIRMATION_UNAVAILABLE',
      });
      expect(await call('confirm_dental_entry', { draftId, confirmed: true })).toMatchObject({
        errors: [{ path: 'confirmed', code: 'INVALID_VALUE' }],
      });
      expect(await visitCount(call)).toBe(8);
    });

    it('leaves the question to the agent only if the user configured that', async () => {
      const call = await agent({ env: { MCP_CONFIRMATION: 'agent' } });
      const { draftId } = await call('prepare_expense_entry', {
        amount: '250.00',
        currency: 'USD',
        category: 'Root canal',
        paymentDate: '2026-12-22',
        description: 'Root canal treatment',
      });

      expect(await call('confirm_expense_entry', { draftId })).toMatchObject({
        isError: false,
        expense: { amount: '250.00', currency: 'USD', category: 'root_canal' },
      });
    });

    it('does not ask about a draft that cannot be saved', async () => {
      const call = await agent({ answer: YES });
      const incomplete = await call('prepare_expense_entry', { currency: 'USD' });
      expect(incomplete).toMatchObject({ missingFields: ['paymentDate', 'amount', 'category'] });
      const cancelled = await call('prepare_clinic', { name: 'Example' });
      await call('cancel_dental_entry', { draftId: cancelled.draftId });

      const confirm = async (tool: string, { draftId }: { draftId: string }) =>
        (await call(tool, { draftId })).code;
      expect(await confirm('confirm_expense_entry', incomplete)).toBe('DRAFT_INCOMPLETE');
      expect(await confirm('confirm_dental_entry', incomplete)).toBe('DRAFT_TYPE_MISMATCH');
      expect(await confirm('confirm_dental_entry', cancelled)).toBe('DRAFT_CANCELLED');
      expect(asked).toEqual([]);
    });
  });

  it('keeps stdout free of logs and exits when stdin closes', async () => {
    const child = spawn(process.execPath, [SERVER], {
      env: { MONGODB_URI: 'mongodb://127.0.0.1:1/toothwallet', LOG_LEVEL: 'trace' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += String(chunk)));
    child.stderr.on('data', (chunk) => (stderr += String(chunk)));

    await vi.waitFor(() => expect(stderr).toContain('ready'), 10_000);
    const exitCode = new Promise((resolve) => child.once('exit', resolve));
    child.stdin.end();

    expect(await exitCode).toBe(0);
    expect(stdout).toBe('');
  });

  it('NFR-5: logs which tool ran, but nothing about records', async () => {
    const uri = replicaSet.getUri('toothwallet-logs');
    let log = '';
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [SERVER],
      env: { MONGODB_URI: uri, LOG_LEVEL: 'trace', MCP_CONFIRMATION: 'agent' },
      stderr: 'pipe',
    });
    transport.stderr?.on('data', (chunk) => (log += String(chunk)));
    const client = new Client({ name: 'toothwallet-test', version: '1.0.0' });
    await client.connect(transport);
    const name = 'prepare_dental_entry';
    const input = { visitDate: '2026-12-01', notes: 'SECRET', dentist: { name: 'SECRET' } };
    await vi.waitFor(async () => {
      expect((await client.callTool({ name, arguments: input })).isError).toBeFalsy();
    }, 10_000);
    await client.callTool({ name, arguments: { ...input, SECRET: 'SECRET' } });
    await client.close();

    expect(log).toContain('"tool":"prepare_dental_entry","outcome":"ok"');
    expect(log).toContain('"outcome":"VALIDATION_ERROR"');
    expect(log).not.toContain('SECRET');
  });
});
