import { useTranslation } from 'react-i18next';
import { Link, NavLink, useSearchParams } from 'react-router';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const TABS = [
  { key: 'timeline', to: '/history' },
  { key: 'teeth', to: '/history/teeth' },
  { key: 'files', to: '/history/files' },
] as const;

/** Title and tabs shared by the views of Dental History. */
export function HistoryHeader() {
  const { t } = useTranslation();
  // Whose history it is stays the same in every view.
  const memberId = useSearchParams()[0].get('memberId');
  const search = memberId ? `?${new URLSearchParams({ memberId })}` : '';

  return (
    <>
      <PageHeader
        title={t('sections.history.title')}
        subtitle={t('sections.history.subtitle')}
        actions={
          <Button asChild>
            <Link to="/visits/new">{t('actions.addVisit')}</Link>
          </Button>
        }
      />
      <nav aria-label={t('history.views')} className="mb-6 flex gap-6 border-b border-border">
        {TABS.map(({ key, to }) => (
          <NavLink
            key={key}
            to={{ pathname: to, search }}
            end
            className={({ isActive }) =>
              cn(
                '-mb-px flex min-h-11 items-center border-b-2 border-transparent text-muted-foreground hover:text-foreground',
                isActive && 'border-primary font-semibold text-foreground',
              )
            }
          >
            {t(`history.${key}`)}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
