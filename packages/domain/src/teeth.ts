/** The only tooth numbering system in the MVP. Stored with every treatment. */
export const TOOTH_SYSTEM = 'FDI';

const QUADRANTS = [1, 2, 3, 4];
const POSITIONS = [1, 2, 3, 4, 5, 6, 7, 8];

/** The 32 permanent teeth in FDI notation: 11–18, 21–28, 31–38 and 41–48. */
export const PERMANENT_TEETH: readonly number[] = QUADRANTS.flatMap((quadrant) =>
  POSITIONS.map((position) => quadrant * 10 + position),
);

const TEETH = new Set(PERMANENT_TEETH);

export function isPermanentTooth(value: number): boolean {
  return TEETH.has(value);
}

const QUADRANT_NAMES = ['upper right', 'upper left', 'lower left', 'lower right'];
const POSITION_NAMES = [
  'central incisor',
  'lateral incisor',
  'canine',
  'first premolar',
  'second premolar',
  'first molar',
  'second molar',
  'third molar',
];

/**
 * "upper right first molar" for 16, from the patient's point of view. Shown next to the number,
 * because the same number can mean another tooth in US notation (TTH-4).
 */
export function toothName(toothNumber: number): string {
  if (!isPermanentTooth(toothNumber)) throw new RangeError('Not a permanent tooth');
  const quadrant = QUADRANT_NAMES[Math.floor(toothNumber / 10) - 1];
  return `${quadrant} ${POSITION_NAMES[(toothNumber % 10) - 1]}`;
}
