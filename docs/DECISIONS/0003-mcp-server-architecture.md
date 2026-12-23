# ADR 0003: MCP server architecture

**Status:** Proposed · **Date:** 2026-12-22

## Context

Personal AI agents should be able to read Toothwallet data and add to it. The brief requires a separate MCP application, the official TypeScript SDK, STDIO transport, services shared with the REST API and no direct MongoDB access from tool handlers. Since July 2026 the SDK's stable line is version 2, published as `@modelcontextprotocol/server`.

## Decision

1. `apps/mcp` is a separate process, started by the MCP host over STDIO.
2. It uses SDK v2 and its `serveStdio` entry point, which also serves clients using the older protocol.
3. It creates the application services through the same `createServices` function as the API and calls them in process.
4. Handlers parse input, call one service and map the result. Lint forbids importing Mongoose.
5. It exposes 13 focused tools for records, one diagnostic tool, and no resources or prompts.
6. All logs go to stderr.

## Alternatives

- **MCP server as a client of the REST API.** Clean separation, and closer to a remote setup. But the API would have to be running whenever the agent is used, drafts would need REST endpoints, and there would be a second layer of errors to translate. The brief also asks for shared services.
- **MCP inside the API process over HTTP.** One process, but it would expose an unauthenticated MCP endpoint on a local port.
- **SDK v1.** More existing tutorials, but it would mean starting a new project on the previous generation.
- **One generic query tool.** Fewer definitions, but harder for agents to use correctly and harder to restrict.

## Consequences

- REST and MCP cannot drift apart, since they run the same code.
- Agents work without the API running, though MongoDB is still required.
- Two processes write to the same database. MongoDB handles this, and saving a draft uses a transaction.
- The web app does not notice agent writes immediately. TanStack Query refetches when the window regains focus.
- Remote access later needs an HTTP transport and OAuth, but no changes to tools or services.
- Many tutorials still describe SDK v1. Follow the official v2 documentation.
