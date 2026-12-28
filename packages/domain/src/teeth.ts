import type { Language } from './language.js';

/** The only tooth numbering system in the MVP. Stored with every treatment. */
export const TOOTH_SYSTEM = 'FDI';

function numbers(quadrants: number[], teethPerQuadrant: number): number[] {
  return quadrants.flatMap((quadrant) =>
    Array.from({ length: teethPerQuadrant }, (_, index) => quadrant * 10 + index + 1),
  );
}

/** The 32 permanent teeth in FDI notation: 11–18, 21–28, 31–38 and 41–48. */
export const PERMANENT_TEETH: readonly number[] = numbers([1, 2, 3, 4], 8);

/** The 20 primary (baby) teeth in FDI notation: 51–55, 61–65, 71–75 and 81–85. */
export const PRIMARY_TEETH: readonly number[] = numbers([5, 6, 7, 8], 5);

const PRIMARY = new Set(PRIMARY_TEETH);
const TEETH = new Set([...PERMANENT_TEETH, ...PRIMARY_TEETH]);

export function isTooth(value: number): boolean {
  return TEETH.has(value);
}

export function isPrimaryTooth(value: number): boolean {
  return PRIMARY.has(value);
}

const QUADRANT_NAMES = ['upper right', 'upper left', 'lower left', 'lower right'];
const PERMANENT_NAMES = [
  'central incisor',
  'lateral incisor',
  'canine',
  'first premolar',
  'second premolar',
  'first molar',
  'second molar',
  'third molar',
];
/** Always with "baby": a child of eight has both an upper right first molar and a baby one. */
const PRIMARY_NAMES = [
  'central baby incisor',
  'lateral baby incisor',
  'baby canine',
  'first baby molar',
  'second baby molar',
];

/** In Ukrainian, the canine is neuter and all other teeth are masculine. */
const UKRAINIAN_QUADRANTS = {
  masculine: ['верхній правий', 'верхній лівий', 'нижній лівий', 'нижній правий'],
  neuter: ['верхнє праве', 'верхнє ліве', 'нижнє ліве', 'нижнє праве'],
};
const UKRAINIAN_PERMANENT_NAMES = [
  'центральний різець',
  'боковий різець',
  'ікло',
  'перший премоляр',
  'другий премоляр',
  'перший моляр',
  'другий моляр',
  'третій моляр',
];
const UKRAINIAN_PRIMARY_NAMES = [
  'центральний молочний різець',
  'боковий молочний різець',
  'молочне ікло',
  'перший молочний моляр',
  'другий молочний моляр',
];
const CANINE = 3;

/**
 * "upper right first molar" for 16 and "upper right first baby molar" for 54, from the patient's
 * point of view. Shown next to the number, because the same number can mean another tooth in US
 * notation (TTH-4).
 */
export function toothName(toothNumber: number, language: Language = 'en'): string {
  if (!isTooth(toothNumber)) throw new RangeError('Not a tooth');
  const quadrant = (Math.floor(toothNumber / 10) - 1) % QUADRANT_NAMES.length;
  const position = toothNumber % 10;
  const isPrimary = isPrimaryTooth(toothNumber);

  if (language === 'uk') {
    const quadrants = UKRAINIAN_QUADRANTS[position === CANINE ? 'neuter' : 'masculine'];
    const names = isPrimary ? UKRAINIAN_PRIMARY_NAMES : UKRAINIAN_PERMANENT_NAMES;
    return `${quadrants[quadrant]} ${names[position - 1]}`;
  }
  const names = isPrimary ? PRIMARY_NAMES : PERMANENT_NAMES;
  return `${QUADRANT_NAMES[quadrant]} ${names[position - 1]}`;
}
