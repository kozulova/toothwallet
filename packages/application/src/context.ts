import type { RecordSource } from '@toothwallet/domain';

/**
 * Whose records a request is about and where it came from. Every service method takes it first. The
 * API finds the family through the signed-in user, the MCP server in its settings (ADR 0007).
 */
export interface RequestContext {
  familyId: string;
  source: RecordSource;
}
