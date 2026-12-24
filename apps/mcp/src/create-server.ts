import { McpServer } from '@modelcontextprotocol/server';
import type { RequestContext, Services } from '@toothwallet/application';
import type { McpEnv } from '@toothwallet/config';
import { PRODUCT } from '@toothwallet/shared';
import type { Logger } from 'pino';

import { questionState } from './ask-user.js';
import { INSTRUCTIONS } from './instructions.js';
import { ToolRegistry } from './tool-registry.js';
import { registerGetStatus } from './tools/get-status.js';
import { registerReadTools } from './tools/read-tools.js';
import { registerWriteTools } from './tools/write-tools.js';

/** Creates the MCP server for one connection. Tools only call application services. */
export function createServer(services: Services, env: McpEnv, logger: Logger): McpServer {
  const server = new McpServer(
    { name: 'toothwallet', title: PRODUCT.name, version: PRODUCT.version },
    {
      instructions: INSTRUCTIONS,
      requestState: { verify: (state, context) => questionState.verify(state, context) },
    },
  );
  // The configured family (ADR 0007). Tools never accept another one.
  const context: RequestContext = { familyId: env.LOCAL_OWNER_ID, source: 'mcp' };
  const tools = new ToolRegistry(
    server,
    logger,
    async () => (await services.health.getHealth()).database === 'up',
  );

  registerReadTools(tools, services, context);
  registerWriteTools(tools, server, services, context, env.MCP_CONFIRMATION);
  registerGetStatus(tools, services.health);

  return server;
}
