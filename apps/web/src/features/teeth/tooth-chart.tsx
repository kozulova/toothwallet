import { PERMANENT_TEETH, toothName } from '@toothwallet/domain';
import { Check, X } from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { useLabels } from '@/hooks/use-labels';
import { cn } from '@/lib/utils';

import { toothDrawing, VIEW_BOX } from './tooth-shapes';

type ToothChartProps = { label: string } & (
  | { mode: 'select'; selected: number[]; onSelectedChange: (teeth: number[]) => void }
  | { mode: 'overview'; treatmentCounts: ReadonlyMap<number, number> }
  | { mode: 'readonly'; selected: number[] }
);

/** Each half of a jaw as seen from the front: the patient's right is on the left. */
const ROWS = [
  { side: 'upperRight', teeth: [18, 17, 16, 15, 14, 13, 12, 11] },
  { side: 'upperLeft', teeth: [21, 22, 23, 24, 25, 26, 27, 28] },
  { side: 'lowerRight', teeth: [48, 47, 46, 45, 44, 43, 42, 41] },
  { side: 'lowerLeft', teeth: [31, 32, 33, 34, 35, 36, 37, 38] },
] as const;

const ORDER: number[] = ROWS.flatMap(({ teeth }) => [...teeth]);

/**
 * The 32 permanent teeth in FDI notation. Two rows of 16 when there is room, otherwise four rows
 * of 8. The layout follows the width of the chart, not of the window.
 */
export function ToothChart(props: ToothChartProps) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { mode, label } = props;
  const selected = mode === 'overview' ? [] : props.selected;
  const [focused, setFocused] = useState(18);
  const [pointed, setPointed] = useState<number>();
  const grid = useRef<HTMLDivElement>(null);

  function toggle(tooth: number): void {
    if (props.mode !== 'select') return;
    props.onSelectedChange(
      selected.includes(tooth)
        ? selected.filter((other) => other !== tooth)
        : [...selected, tooth].sort((a, b) => a - b),
    );
  }

  /** Arrow keys follow what is on screen, in either layout. */
  function move(event: KeyboardEvent, tooth: number): void {
    const target = nextTooth(event.key, tooth, grid.current);
    if (target === undefined) return;
    event.preventDefault();
    setFocused(target);
    grid.current?.querySelector<HTMLElement>(`[data-tooth="${target}"]`)?.focus();
  }

  function renderTooth(tooth: number) {
    const isSelected = selected.includes(tooth);
    const count = mode === 'overview' ? (props.treatmentCounts.get(tooth) ?? 0) : 0;
    const face = (
      <ToothFace
        tooth={tooth}
        state={isSelected ? 'selected' : count > 0 ? 'treated' : 'plain'}
        count={mode === 'overview' ? count : undefined}
      />
    );
    const common = {
      'data-tooth': tooth,
      tabIndex: tooth === focused ? 0 : -1,
      onKeyDown: (event: KeyboardEvent) => move(event, tooth),
      onFocus: () => {
        setFocused(tooth);
        setPointed(tooth);
      },
      onBlur: () => setPointed(undefined),
      onPointerEnter: () => setPointed(tooth),
      onPointerLeave: () => setPointed(undefined),
      className: 'group flex w-full flex-col items-center rounded-md py-1 hover:bg-accent',
    };

    if (mode === 'readonly') {
      return <div className="flex flex-col items-center py-1">{face}</div>;
    }
    if (mode === 'overview') {
      return (
        <Link
          {...common}
          to={`/history/teeth/${tooth}`}
          aria-label={`${labels.tooth(tooth)}, ${t('teeth.treatments', { count })}`}
        >
          {face}
        </Link>
      );
    }
    return (
      <button
        {...common}
        type="button"
        aria-pressed={isSelected}
        aria-label={labels.tooth(tooth)}
        onClick={() => toggle(tooth)}
      >
        {face}
      </button>
    );
  }

  const chart = (
    <div ref={grid} className="grid gap-x-3 gap-y-1 @2xl:grid-cols-2 @2xl:gap-y-0">
      {ROWS.map(({ side, teeth }, index) => (
        <div
          key={side}
          className={cn(
            index === 2 && 'mt-3 @2xl:mt-0 @2xl:border-t @2xl:pt-2',
            index === 3 && '@2xl:border-t @2xl:pt-2',
          )}
        >
          <p
            className={cn(
              'text-xs text-muted-foreground',
              index % 2 === 1 && '@2xl:text-right',
              index >= 2 && '@2xl:sr-only',
            )}
          >
            <span className="@2xl:hidden">{t(`teeth.sides.${side}`)}</span>
            <span className="hidden @2xl:inline">
              {t(index % 2 === 0 ? 'teeth.patientsRight' : 'teeth.patientsLeft')}
            </span>
          </p>
          <div className="grid grid-cols-8">
            {teeth.map((tooth) => (
              <div key={tooth}>{renderTooth(tooth)}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  if (mode === 'readonly') {
    return (
      <div
        role="img"
        aria-label={`${label}: ${selected.map(labels.tooth).join('; ') || t('teeth.none')}`}
        className="@container"
      >
        {chart}
      </div>
    );
  }

  return (
    <div className="@container">
      <div role="group" aria-label={label}>
        {chart}
      </div>
      <p aria-hidden className="mt-1 h-5 text-center text-sm text-muted-foreground">
        {pointed && labels.tooth(pointed)}
      </p>
      {mode === 'select' && selected.length > 0 && (
        <ul className="mt-1 flex flex-wrap gap-2">
          {selected.map((tooth) => (
            <li key={tooth}>
              <button
                type="button"
                onClick={() => toggle(tooth)}
                aria-label={t('teeth.remove', { tooth: labels.tooth(tooth) })}
                className="flex min-h-9 items-center gap-1.5 rounded-md bg-primary-soft px-2.5 text-left text-sm hover:bg-accent"
              >
                {labels.tooth(tooth)}
                <X aria-hidden size={14} />
              </button>
            </li>
          ))}
          <li>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9"
              onClick={() => props.onSelectedChange([])}
            >
              {t('actions.clearAll')}
            </Button>
          </li>
        </ul>
      )}
    </div>
  );
}

function ToothFace({
  tooth,
  state,
  count,
}: {
  tooth: number;
  state: 'plain' | 'selected' | 'treated';
  /** Number of treatments, in the overview. */
  count?: number | undefined;
}) {
  const { outline, grooves, transform } = toothDrawing(tooth);

  return (
    <>
      <span className={cn('text-xs tabular-nums', state !== 'plain' && 'font-bold')}>{tooth}</span>
      <span className="relative">
        <svg viewBox={`0 0 ${VIEW_BOX} ${VIEW_BOX}`} aria-hidden className="size-9">
          <g
            transform={transform}
            strokeWidth={0.45}
            strokeLinejoin="round"
            strokeLinecap="round"
            className={cn(
              'fill-accent stroke-input group-hover:stroke-primary',
              state === 'selected' && 'fill-primary stroke-primary',
              state === 'treated' && 'fill-primary-soft stroke-primary',
            )}
          >
            <path d={outline} />
            {state !== 'selected' && <path d={grooves} fill="none" opacity={0.7} />}
          </g>
        </svg>
        {state === 'selected' && (
          <Check
            aria-hidden
            size={14}
            strokeWidth={3}
            className="absolute inset-0 m-auto text-primary-foreground"
          />
        )}
      </span>
      {count !== undefined && (
        // Drawn by CSS: the link's name already says how many treatments there are.
        <span
          data-count={count || ' '}
          className="text-xs whitespace-pre text-primary tabular-nums after:content-[attr(data-count)]"
        />
      )}
    </>
  );
}

function nextTooth(key: string, tooth: number, grid: HTMLElement | null): number | undefined {
  const index = ORDER.indexOf(tooth);
  switch (key) {
    case 'ArrowLeft':
      return ORDER[index - 1];
    case 'ArrowRight':
      return ORDER[index + 1];
    case 'Home':
      return ORDER[index - (index % 8)];
    case 'End':
      return ORDER[index - (index % 8) + 7];
    case 'ArrowUp':
    case 'ArrowDown':
      return grid ? verticalNeighbor(tooth, key === 'ArrowUp' ? -1 : 1, grid) : undefined;
    default:
      return undefined;
  }
}

/** The closest tooth in the row above or below, as it is laid out now. */
function verticalNeighbor(tooth: number, direction: 1 | -1, grid: HTMLElement) {
  const centers = PERMANENT_TEETH.flatMap((other) => {
    const box = grid.querySelector(`[data-tooth="${other}"]`)?.getBoundingClientRect();
    return box ? [{ tooth: other, x: box.x + box.width / 2, y: box.y + box.height / 2 }] : [];
  });
  const from = centers.find((center) => center.tooth === tooth);
  if (!from) return undefined;

  return centers
    .filter(({ y }) => (y - from.y) * direction > 1)
    .sort(
      (a, b) =>
        Math.abs(a.y - from.y) - Math.abs(b.y - from.y) ||
        Math.abs(a.x - from.x) - Math.abs(b.x - from.x),
    )[0]?.tooth;
}

/** Tooth numbers for lists, each with its name for screen readers and as a tooltip. */
export function ToothTags({ teeth, max = 4 }: { teeth: readonly number[]; max?: number }) {
  if (teeth.length === 0) return null;

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {teeth.slice(0, max).map((tooth) => (
        <span
          key={tooth}
          title={toothName(tooth)}
          className="rounded-sm bg-primary-soft px-1.5 text-sm font-medium tabular-nums"
        >
          {tooth}
          <span className="sr-only">, {toothName(tooth)}</span>
        </span>
      ))}
      {teeth.length > max && (
        <span className="text-sm text-muted-foreground">+{teeth.length - max}</span>
      )}
    </span>
  );
}
