import { isCurrencyCode } from '@toothwallet/domain';
import { useSyncExternalStore } from 'react';
import * as z from 'zod';

/**
 * Display settings of this browser. They hold no dental data (SET-5). index.html reads the theme
 * from the same place before the first paint.
 */
const STORAGE_KEY = 'toothwallet.settings';

export const DATE_FORMATS = ['text', 'dmy', 'mdy', 'iso'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

export const THEMES = ['light', 'dark', 'device'] as const;
export type Theme = (typeof THEMES)[number];

// A damaged value falls back to its default without affecting the others.
const settingsSchema = z.object({
  currency: z.string().refine(isCurrencyCode).catch('USD'),
  dateFormat: z.enum(DATE_FORMATS).catch('text'),
  theme: z.enum(THEMES).catch('device'),
});
export type Settings = z.infer<typeof settingsSchema>;

function load(): Settings {
  try {
    return settingsSchema.parse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
  } catch {
    return settingsSchema.parse({});
  }
}

let current = load();
const listeners = new Set<() => void>();
const darkDevice = () => window.matchMedia('(prefers-color-scheme: dark)');

let isAlwaysLight = false;

function applyTheme(): void {
  const dark =
    !isAlwaysLight &&
    (current.theme === 'dark' || (current.theme === 'device' && darkDevice().matches));
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function updateSettings(changes: Partial<Settings>): void {
  current = { ...current, ...changes };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage can be blocked. The setting then lasts until the page closes.
  }
  applyTheme();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => current);
}

/** The public pages have no dark version. Returns what brings back the chosen theme. */
export function keepLight(): () => void {
  isAlwaysLight = true;
  applyTheme();
  return () => {
    isAlwaysLight = false;
    applyTheme();
  };
}

/** Follows the device while the theme is "device". */
export function watchDeviceTheme(): void {
  applyTheme();
  darkDevice().addEventListener('change', applyTheme);
}
