import type { RecordSource } from '@toothwallet/domain';

/**
 * Who a request is for and where it came from. Every service method takes it first, so services
 * never know that there is only one user (ADR 0005).
 */
export interface RequestContext {
  ownerId: string;
  source: RecordSource;
}
