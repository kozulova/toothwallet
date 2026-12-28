/** Languages that people can choose, as BCP 47 codes. Stored data never depends on the language. */
export const LANGUAGES = ['uk', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
