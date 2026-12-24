import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import {
  COLORS,
  type DemoTreatment,
  HIGHEST_MONTH,
  MONTHS,
  NAMES,
  PEOPLE,
  type Person,
  spentIn,
  usd,
} from './demo-data';

/** Pieces of Toothwallet's own screens, drawn again with example data. */

/** A picture for screen readers: one description instead of many invented numbers. */
export function Picture({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="img" aria-label={label} className={cn('text-sm', className)}>
      {children}
    </div>
  );
}

export function MockCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-xl bg-popover p-4 shadow-window md:p-5', className)}>
      {children}
    </div>
  );
}

export function Initial({ person, className }: { person: Person; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-ink',
        COLORS[person].soft,
        className,
      )}
    >
      {NAMES[person][0]}
    </span>
  );
}

export function TreatmentRow({
  treatment: { person, name, day, month, cost },
  showPerson = true,
}: {
  treatment: DemoTreatment;
  showPerson?: boolean;
}) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Initial person={person} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {showPerson && `${NAMES[person]}, `}
          {day} {month}
        </span>
      </span>
      <span className="font-semibold tabular-nums">{usd(cost)}</span>
    </li>
  );
}

/** Spending per month. Each color is one person. */
export function MonthBars({ person, className }: { person?: Person; className?: string }) {
  return (
    <div className={cn('@container flex h-36 items-end gap-1 sm:gap-1.5', className)}>
      {MONTHS.map((month) => (
        <div key={month} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5">
          <div className="grow-bars flex min-h-0 flex-1 flex-col justify-end">
            {PEOPLE.map((one) => {
              const spent = person && person !== one ? 0 : spentIn(month, one);
              return (
                <div
                  key={one}
                  className={cn(
                    'rounded-sm bg-clip-padding transition-[height] duration-500',
                    spent > 0 && 'border-t-2 border-transparent',
                    COLORS[one].strong,
                  )}
                  style={{ height: `${(spent / HIGHEST_MONTH) * 100}%` }}
                />
              );
            })}
          </div>
          <span className="border-t pt-1 text-center text-[11px] text-muted-foreground">
            <span className="@md:hidden">{month[0]}</span>
            <span className="hidden @md:inline">{month}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
