import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';

/** One fact with its label. The whole card opens the page it belongs to. */
export function SummaryCard({
  label,
  to,
  className,
  children,
}: {
  label: string;
  to: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={cn('flex flex-col gap-1 rounded-lg bg-card p-4 hover:bg-accent lg:p-6', className)}
    >
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-[28px]/[34px] font-semibold wrap-anywhere">{children}</span>
    </Link>
  );
}
