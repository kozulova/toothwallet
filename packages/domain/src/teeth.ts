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

/**
 * "upper right first molar" for 16 and "upper right first baby molar" for 54, from the patient's
 * point of view. Shown next to the number, because the same number can mean another tooth in US
 * notation (TTH-4).
 */
export function toothName(toothNumber: number): string {
  if (!isTooth(toothNumber)) throw new RangeError('Not a tooth');
  const quadrant = QUADRANT_NAMES[(Math.floor(toothNumber / 10) - 1) % QUADRANT_NAMES.length];
  const names = isPrimaryTooth(toothNumber) ? PRIMARY_NAMES : PERMANENT_NAMES;
  return `${quadrant} ${names[(toothNumber % 10) - 1]}`;
}
