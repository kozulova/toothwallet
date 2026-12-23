import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { PRODUCT } from './product.js';

it('uses the same version as the root package.json', () => {
  const root = JSON.parse(
    readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
  ) as { version: string };

  expect(PRODUCT.version).toBe(root.version);
});
