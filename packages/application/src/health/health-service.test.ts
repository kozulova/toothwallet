import { describe, expect, it } from 'vitest';

import { HealthService } from './health-service.js';

describe('HealthService', () => {
  it('reports ok when the database is available', async () => {
    const service = new HealthService({ isAvailable: () => Promise.resolve(true) });

    expect(await service.getHealth()).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('reports unavailable when the database is not', async () => {
    const service = new HealthService({ isAvailable: () => Promise.resolve(false) });

    expect(await service.getHealth()).toMatchObject({ status: 'unavailable', database: 'down' });
  });
});
