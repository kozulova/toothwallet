import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

/** A tooth that closes like a wallet. The same drawing is in public/favicon.svg. */
export function Logo({
  className,
  nameClassName,
}: {
  className?: string;
  /** For example to hide the name where there is only room for the drawing. */
  nameClassName?: string;
}) {
  const { t } = useTranslation();

  return (
    <span className={cn('flex items-center gap-2 text-xl font-semibold', className)}>
      <svg aria-hidden viewBox="0 0 32 32" className="size-[1.5em] shrink-0">
        <path
          className="fill-primary"
          d="M9.5 4C5.5 4 3 7 3 11c0 3.6 1.6 5.6 2.3 8.6C6 23 6.3 28 9.2 28c3 0 2.6-7.5 6.8-7.5S19.8 28 22.8 28c2.9 0 3.2-5 3.9-8.4C27.4 16.6 29 14.6 29 11c0-4-2.5-7-6.5-7-2.6 0-4 1.2-6.5 1.2S12.1 4 9.5 4Z"
        />
        <path className="fill-background" d="M29.5 9.5h-8a3.5 3.5 0 0 0 0 7h7z" />
        <circle cx="22" cy="13" r="1.5" className="fill-primary" />
      </svg>
      <span className={nameClassName}>{t('app.name')}</span>
    </span>
  );
}
