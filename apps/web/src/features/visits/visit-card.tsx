import type { VisitDto } from '@toothwallet/shared';
import { Paperclip } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ItemMenu } from '@/components/list-parts';
import { CurrencyTotals } from '@/components/money';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useMemberName } from '@/features/family/use-members';
import { useLabels } from '@/hooks/use-labels';

import { TreatmentSummary } from './treatment-summary';

export function VisitCard({ visit, onDelete }: { visit: VisitDto; onDelete: () => void }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const nameOfMember = useMemberName();
  const date = labels.date(visit.visitDate);

  return (
    <article className="relative flex flex-col gap-2 rounded-lg bg-card p-4 pr-2 hover:bg-accent lg:p-6 lg:pr-3">
      <div className="flex items-start justify-between gap-3 pr-2">
        <div className="min-w-0">
          <h3 className="font-semibold">
            <Link to={`/visits/${visit.id}`} className="after:absolute after:inset-0">
              {date}
            </Link>
          </h3>
          <p className="text-muted-foreground wrap-anywhere">
            {[
              nameOfMember(visit.member),
              visit.clinic?.name ?? t('clinics.none'),
              visit.dentist?.name,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <CurrencyTotals
          totals={visit.totalsByCurrency}
          className="shrink-0 text-right font-semibold"
        />
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pb-1">
          <TreatmentSummary treatments={visit.treatments} />
          {visit.attachmentCount > 0 && (
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <Paperclip aria-hidden size={14} />
              {t('files.count', { count: visit.attachmentCount })}
            </span>
          )}
        </div>
        <div className="relative z-1 -mb-2">
          <ItemMenu label={date}>
            <DropdownMenuItem asChild>
              <Link to={`/visits/${visit.id}`}>{t('visits.view')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to={`/visits/${visit.id}/edit`}>{t('visits.edit')}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              {t('visits.delete')}
            </DropdownMenuItem>
          </ItemMenu>
        </div>
      </div>
    </article>
  );
}
