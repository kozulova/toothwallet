import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import type { Person } from './demo-data';

const INK = 'var(--color-ink)';
const FACE = '#fffaf4';
const BODY: Record<Person, string> = {
  alex: 'var(--color-mint)',
  sarah: 'var(--color-lilac)',
  emma: 'var(--color-peach)',
  noah: 'var(--color-sky)',
};

const FRINGE = 'M26 44C28 31 41 27 50 30c10 0 17 5 20 14 4-17-8-25-22-25S22 27 26 44Z';

const HAIR: Record<Person, { behind?: ReactNode; front: ReactNode }> = {
  alex: {
    front: <path d="M25 45C22 26 36 18 49 19c16 0 25 11 22 26-3-9-8-12-15-12-10 2-23 0-31 12Z" />,
  },
  sarah: {
    behind: <path d="M22 72C16 32 30 17 48 17s32 15 26 55c-1 5-51 5-52 0Z" />,
    front: <path d={FRINGE} />,
  },
  emma: {
    behind: (
      <>
        <circle cx="26" cy="25" r="9" />
        <circle cx="70" cy="25" r="9" />
      </>
    ),
    front: <path d={FRINGE} />,
  },
  noah: {
    front: (
      <>
        {[
          [28, 35],
          [34, 26],
          [44, 21],
          [55, 22],
          [64, 28],
          [69, 36],
        ].map(([cx, cy]) => (
          <circle key={cx} cx={cx} cy={cy} r="7.5" />
        ))}
      </>
    ),
  },
};

/** One of the family. All of them show their teeth, and Noah has just lost one. */
export function Portrait({ person, className }: { person: Person; className?: string }) {
  const { behind, front } = HAIR[person];

  return (
    <svg aria-hidden viewBox="0 0 96 96" className={cn('block', className)}>
      <g fill={INK}>{behind}</g>
      <path d="M10 97c1-19 18-26 38-26s37 7 38 26Z" fill={BODY[person]} />
      <path d="M41 62h14v12c0 9-14 9-14 0Z" fill={FACE} />
      <circle cx="48" cy="46" r="23" fill={FACE} />
      <g fill={INK}>{front}</g>
      <g fill={BODY[person]} opacity="0.35">
        <circle cx="33" cy="51" r="3.5" />
        <circle cx="63" cy="51" r="3.5" />
      </g>
      <circle cx="39.5" cy="44" r="2.3" fill={INK} />
      <circle cx="56.5" cy="44" r="2.3" fill={INK} />
      <path d="M37.5 51h21a10.5 10.5 0 0 1-21 0Z" fill={INK} />
      <path d="M39 51h18v2.2a2 2 0 0 1-2 2H41a2 2 0 0 1-2-2Z" fill="#fff" />
      {person === 'noah' && <path d="M48.5 51h4.5v4.5h-4.5Z" fill={INK} />}
    </svg>
  );
}
