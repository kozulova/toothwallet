import { type HealthReport, PRODUCT } from '@toothwallet/shared';

import type { DatabaseProbe } from '../ports.js';

export class HealthService {
  constructor(private readonly database: DatabaseProbe) {}

  async getHealth(): Promise<HealthReport> {
    const databaseUp = await this.database.isAvailable();

    return {
      status: databaseUp ? 'ok' : 'unavailable',
      version: PRODUCT.version,
      database: databaseUp ? 'up' : 'down',
    };
  }
}
