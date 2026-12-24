import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/** One question that opens. The browser's own element, so keyboard and page search work. */
export function AccordionItem({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-b">
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-4 text-lg font-semibold hover:text-primary [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="max-w-prose pb-6 text-muted-foreground">{children}</div>
    </details>
  );
}
