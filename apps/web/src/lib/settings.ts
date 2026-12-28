import { isCurrencyCode, type Language, LANGUAGES } from '@toothwallet/domain';
import i18next from 'i18next';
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

/** The first language of the browser that Toothwallet speaks. */
function deviceLanguage(): Language {
  for (const tag of navigator.languages) {
    const language = LANGUAGES.find((known) => known === tag.split('-')[0]);
    if (language) return language;
  }
  return 'en';
}

// A damaged value falls back to its default without affecting the others.
const settingsSchema = z.object({
  language: z.enum(LANGUAGES).catch(deviceLanguage),
  currency: z
    .string()
    .refine(isCurrencyCode)
    .catch(() => (deviceLanguage() === 'uk' ? 'UAH' : 'USD')),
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

function applyLanguage(): void {
  document.documentElement.lang = current.language;
  if (i18next.isInitialized && i18next.language !== current.language) {
    void i18next.changeLanguage(current.language);
  }
}

/** For formats outside of components. Components change with the texts. */
export const currentLanguage = (): Language => current.language;

export function updateSettings(changes: Partial<Settings>): void {
  current = { ...current, ...changes };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage can be blocked. The setting then lasts until the page closes.
  }
  applyTheme();
  applyLanguage();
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

/** Applies the saved settings, and follows the device while the theme is "device". */
export function startSettings(): void {
  applyLanguage();
  applyTheme();
  darkDevice().addEventListener('change', applyTheme);
}
