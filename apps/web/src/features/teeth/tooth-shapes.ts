import { isPrimaryTooth } from '@toothwallet/domain';

/**
 * Original drawings of the biting surface of each tooth, as simple outlines with their
 * main grooves. Sizes are typical crown widths in millimetres: front to back along the jaw (width)
 * and cheek to tongue (depth). They show how teeth differ, not anyone's actual teeth.
 */
interface Shape {
  width: number;
  depth: number;
}

/** By position from the midline: central incisor first, third molar last. */
const UPPER: Shape[] = [
  { width: 8.5, depth: 7 },
  { width: 6.5, depth: 6 },
  { width: 7.5, depth: 8 },
  { width: 7, depth: 9 },
  { width: 7, depth: 9 },
  { width: 10, depth: 11 },
  { width: 9, depth: 11 },
  { width: 8.5, depth: 10 },
];
const LOWER: Shape[] = [
  { width: 5, depth: 6 },
  { width: 5.5, depth: 6.5 },
  { width: 7, depth: 7.5 },
  { width: 7, depth: 7.5 },
  { width: 7, depth: 8 },
  { width: 11, depth: 10.5 },
  { width: 10.5, depth: 10 },
  { width: 10, depth: 9.5 },
];

/** Baby teeth are smaller, and have two molars but no premolars. */
const UPPER_PRIMARY: Shape[] = [
  { width: 6.5, depth: 5 },
  { width: 5.1, depth: 4 },
  { width: 7, depth: 7 },
  { width: 7.3, depth: 8.5 },
  { width: 8.2, depth: 10 },
];
const LOWER_PRIMARY: Shape[] = [
  { width: 4.2, depth: 4 },
  { width: 4.1, depth: 4 },
  { width: 5, depth: 4.8 },
  { width: 7.7, depth: 7 },
  { width: 9.9, depth: 8.7 },
];

export const VIEW_BOX = 12;
const CENTER = VIEW_BOX / 2;

export interface ToothDrawing {
  outline: string;
  grooves: string;
  /** Turns a drawing made for the upper right quadrant into this tooth's quadrant. */
  transform: string;
}

/** Drawings are made for the upper right quadrant: cheek side up, midline to the right. */
export function toothDrawing(toothNumber: number): ToothDrawing {
  const isPrimary = isPrimaryTooth(toothNumber);
  // Quadrants 5 to 8 are 1 to 4 for baby teeth.
  const quadrant = Math.floor(toothNumber / 10) - (isPrimary ? 4 : 0);
  const isUpper = quadrant <= 2;
  const sizes = isPrimary ? (isUpper ? UPPER_PRIMARY : LOWER_PRIMARY) : isUpper ? UPPER : LOWER;
  const place = toothNumber % 10;
  const { width, depth } = sizes[place - 1]!;
  // Baby molars, 4 and 5, are drawn like the first molars, 6 and 7.
  const position = isPrimary && place >= 4 ? place + 2 : place;

  const mirrorX = quadrant === 2 || quadrant === 3 ? -1 : 1;
  const mirrorY = isUpper ? 1 : -1;

  // Points are given as fractions of the half width and half depth.
  const at = (x: number, y: number) =>
    `${round(CENTER + (x * width) / 2)} ${round(CENTER + (y * depth) / 2)}`;

  return {
    outline: outline(position, isUpper, at),
    grooves: grooves(position, isUpper, at),
    transform: `translate(${CENTER} ${CENTER}) scale(${mirrorX} ${mirrorY}) translate(${-CENTER} ${-CENTER})`,
  };
}

type At = (x: number, y: number) => string;

function outline(position: number, isUpper: boolean, at: At): string {
  // Incisors: wide and flat at the lip, narrowing towards the tongue.
  if (position <= 2) {
    return `M${at(-1, -0.45)} Q${at(0, -1.25)} ${at(1, -0.45)} C${at(0.95, 0.35)} ${at(0.5, 1)} ${at(0, 1)} C${at(-0.5, 1)} ${at(-0.95, 0.35)} ${at(-1, -0.45)} Z`;
  }
  // Canines: one strong point towards the lip.
  if (position === 3) {
    return `M${at(0, -1)} C${at(0.55, -0.85)} ${at(1, -0.35)} ${at(1, 0)} C${at(0.95, 0.6)} ${at(0.5, 1)} ${at(0, 1)} C${at(-0.5, 1)} ${at(-0.95, 0.6)} ${at(-1, 0)} C${at(-1, -0.35)} ${at(-0.55, -0.85)} ${at(0, -1)} Z`;
  }
  // Premolars: rounded, slightly narrower towards the tongue.
  if (position <= 5) {
    return `M${at(-1, -0.25)} C${at(-1, -0.85)} ${at(-0.5, -1)} ${at(0, -1)} C${at(0.5, -1)} ${at(1, -0.85)} ${at(1, -0.25)} C${at(0.95, 0.6)} ${at(0.6, 1)} ${at(0, 1)} C${at(-0.6, 1)} ${at(-0.95, 0.6)} ${at(-1, -0.25)} Z`;
  }
  // Upper molars: a slanted square with a dip between the two cheek cusps.
  if (isUpper) {
    return `M${at(-0.9, -0.6)} C${at(-0.8, -1)} ${at(-0.3, -1.02)} ${at(0.05, -0.9)} C${at(0.4, -1.05)} ${at(0.95, -1)} ${at(1, -0.55)} C${at(1.02, 0)} ${at(1, 0.4)} ${at(0.85, 0.7)} C${at(0.65, 1.02)} ${at(0.2, 1)} ${at(-0.1, 0.92)} C${at(-0.55, 1)} ${at(-0.95, 0.75)} ${at(-0.95, 0.35)} C${at(-1, 0)} ${at(-0.98, -0.3)} ${at(-0.9, -0.6)} Z`;
  }
  // Lower molars: a longer rectangle with two dips on the cheek side.
  return `M${at(-0.95, -0.35)} C${at(-0.95, -0.85)} ${at(-0.65, -0.95)} ${at(-0.35, -0.9)} C${at(-0.15, -1.02)} ${at(0.15, -1.02)} ${at(0.35, -0.92)} C${at(0.7, -1)} ${at(1, -0.8)} ${at(1, -0.35)} C${at(1.02, 0.2)} ${at(1, 0.6)} ${at(0.8, 0.85)} C${at(0.55, 1.02)} ${at(0.2, 0.98)} ${at(0, 0.92)} C${at(-0.3, 1.02)} ${at(-0.7, 1)} ${at(-0.85, 0.7)} C${at(-1, 0.4)} ${at(-0.98, 0)} ${at(-0.95, -0.35)} Z`;
}

function grooves(position: number, isUpper: boolean, at: At): string {
  // The cutting edge
  if (position <= 2) return `M${at(-0.7, -0.4)} Q${at(0, -0.72)} ${at(0.7, -0.4)}`;
  // Ridges that meet at the point
  if (position === 3) {
    return `M${at(-0.65, -0.05)} L${at(0, -0.4)} L${at(0.65, -0.05)} M${at(0, -0.4)} L${at(0, 0.5)}`;
  }
  // One groove between two cusps
  if (position <= 5) {
    return `M${at(-0.55, 0.05)} Q${at(0, 0.2)} ${at(0.55, 0.05)} M${at(-0.55, 0.05)} L${at(-0.7, -0.15)} M${at(0.55, 0.05)} L${at(0.7, -0.15)}`;
  }
  // Four cusps, with the oblique ridge of upper molars left open
  if (isUpper) {
    return `M${at(0.05, -0.75)} L${at(0.1, -0.05)} L${at(0.65, 0)} M${at(0.1, -0.05)} L${at(-0.1, 0.05)} M${at(-0.6, -0.1)} Q${at(-0.4, 0.35)} ${at(-0.15, 0.75)}`;
  }
  // Four or five cusps around a cross
  const cross = `M${at(-0.7, 0.05)} Q${at(0, -0.1)} ${at(0.7, 0.05)} M${at(0.02, -0.02)} L${at(0, 0.75)} M${at(0.3, -0.02)} L${at(0.35, -0.75)}`;
  return position === 6 ? `${cross} M${at(-0.35, -0.02)} L${at(-0.4, -0.72)}` : cross;
}

const round = (value: number) => Math.round(value * 100) / 100;
