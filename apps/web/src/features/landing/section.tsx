import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { cn } from '@/lib/utils';

export const WIDTH = 'mx-auto w-full max-w-[1200px] px-5 md:px-8';

export const SECTION_LINKS = ['features', 'how-it-works', 'families', 'faq'] as const;
export type SectionId = (typeof SECTION_LINKS)[number];

/**
 * Goes to a section, from another public page too. Keeps the page that was asked for before signing
 * in, and adds nothing to the browser's history.
 */
export function SectionLink({
  section,
  className,
  onClick,
  children,
}: {
  section: SectionId;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const { state } = useLocation() as { state: unknown };

  return (
    <Link
      to={{ pathname: '/', hash: section }}
      replace
      state={state}
      className={className}
      onClick={() => {
        onClick?.();
        document.getElementById(section)?.scrollIntoView();
      }}
    >
      {children}
    </Link>
  );
}

export function SectionTitle({
  title,
  text,
  className,
}: {
  title: string;
  text?: string;
  className?: string;
}) {
  return (
    <div className={cn('max-w-2xl', className)}>
      <h2 className="font-display text-[34px]/[1.1] font-semibold tracking-[-0.01em] text-balance text-ink md:text-5xl/[1.08]">
        {title}
      </h2>
      {text && <p className="mt-4 text-lg/7 text-pretty text-muted-foreground">{text}</p>}
    </div>
  );
}
