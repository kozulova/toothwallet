import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'server',
          environment: 'node',
          include: ['packages/*/src/**/*.test.ts', 'apps/{api,mcp}/src/**/*.test.ts'],
          // The first run downloads a MongoDB binary for the integration tests.
          hookTimeout: 300_000,
          testTimeout: 20_000,
        },
      },
      'apps/web',
    ],
  },
});
