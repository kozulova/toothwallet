import { MAX_PAGE_SIZE } from '@toothwallet/shared';

import type { Page, PageRequest } from '../repositories.js';

/** Loads every page of a list. */
export async function all<T>(load: (page: PageRequest) => Promise<Page<T>>): Promise<T[]> {
  const records: T[] = [];
  for (let page = 1; ; page += 1) {
    const { items } = await load({ page, pageSize: MAX_PAGE_SIZE });
    records.push(...items);
    if (items.length < MAX_PAGE_SIZE) return records;
  }
}
