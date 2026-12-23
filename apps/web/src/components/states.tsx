import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/** Shown when there is nothing yet: one sentence and what to do about it. */
export function EmptyState({
  title,
  description,
  actions,
}: {
  title?: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex max-w-prose flex-col items-start gap-4 py-6">
      <div>
        {title && <h2 className="mb-1 text-lg font-semibold">{title}</h2>}
        <p className="text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Shown in place of a section that could not be loaded. */
export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();

  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-6">
      <p className="flex items-center gap-2">
        <CircleAlert aria-hidden size={20} className="shrink-0 text-destructive" />
        {t('states.loadFailed')}
      </p>
      <Button variant="outline" onClick={onRetry}>
        {t('actions.tryAgain')}
      </Button>
    </div>
  );
}

/** Placeholder rows. They fade in after 200 ms, so quick answers do not flicker. */
export function LoadingRows({
  rows = 3,
  className = 'h-24',
}: {
  rows?: number;
  className?: string;
}) {
  const { t } = useTranslation();

  return (
    <div
      role="status"
      aria-label={t('states.loading')}
      className="flex animate-in flex-col gap-3 delay-200 duration-200 fill-mode-backwards fade-in-0"
    >
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={className} />
      ))}
    </div>
  );
}
