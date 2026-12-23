import { cn } from '@/lib/utils';

const VISIBLE_END = 10;

/** One line. A long name is shortened in the middle, so its extension stays visible. */
export function FileName({ name, className }: { name: string; className?: string }) {
  const split = Math.max(0, name.length - VISIBLE_END);

  return (
    <span title={name} className={cn('flex min-w-0 whitespace-pre', className)}>
      <span className="truncate">{name.slice(0, split)}</span>
      <span className="shrink-0">{name.slice(split)}</span>
    </span>
  );
}
