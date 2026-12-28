import { describe, expect, it } from 'vitest';

import en from './en.json';
import uk from './uk.json';

type Texts = { [key: string]: string | Texts };

function flat(texts: Texts, path = ''): [key: string, text: string][] {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[path + key, value] as [string, string]]
      : flat(value, `${path}${key}.`),
  );
}

const PLURAL = /_(zero|one|few|many|other)$/;
const withoutPlural = (key: string) => key.replace(PLURAL, '');
const values = (text: string) => [...new Set(text.match(/{{\w+}}/g))].sort();

const english = flat(en);
const ukrainian = flat(uk);

describe('Ukrainian texts', () => {
  it('exist for every English text, and no others', () => {
    const keys = (texts: typeof english) => [...new Set(texts.map(([key]) => withoutPlural(key)))];
    expect(keys(ukrainian).sort()).toEqual(keys(english).sort());
  });

  it('have all plural forms that the language needs', () => {
    const keys = new Set(ukrainian.map(([key]) => key));
    const plurals = new Set(
      english
        .map(([key]) => key)
        .filter((key) => PLURAL.test(key))
        .map(withoutPlural),
    );
    for (const key of plurals) {
      for (const form of new Intl.PluralRules('uk').resolvedOptions().pluralCategories) {
        expect(keys, `${key}_${form}`).toContain(`${key}_${form}`);
      }
    }
  });

  it('use the same values, and always the number where one word covers 1 and 21', () => {
    const inEnglish = new Map(
      english.map(([key, text]) => [withoutPlural(key), values(text)] as const),
    );
    for (const [key, text] of ukrainian) {
      if (key.endsWith('_zero')) continue;
      expect(values(text), key).toEqual(inEnglish.get(withoutPlural(key)));
    }
  });

  it('are translated', () => {
    const same = ['app.name', 'settings.languages.uk', 'settings.languages.en'];
    const texts = new Map(english);
    for (const [key, text] of ukrainian) {
      if (text && !same.includes(key)) expect(text, key).not.toBe(texts.get(key));
    }
  });
});
