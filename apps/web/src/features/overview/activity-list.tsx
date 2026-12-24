import type { DashboardDto } from '@toothwallet/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { CurrencyTotals, MoneyText } from '@/components/money';
import { useReturnState } from '@/components/route-dialog';
import { useMemberName } from '@/features/family/use-members';
import { TreatmentSummary } from '@/features/visits/treatment-summary';
import { useLabels } from '@/hooks/use-labels';

/** The newest visits, with what they cost, and expenses that belong to no visit. */
export function ActivityList({ items }: { items: DashboardDto['recentActivity'] }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const state = useReturnState();
  const nameOfMember = useMemberName();
  const titled = (item: DashboardDto['recentActivity'][number], title: string) =>
    [nameOfMember(item.type === 'visit' ? item.visit.member : item.expense.member), title]
      .filter(Boolean)
      .join(' · ');

  return (
    <ul>
      {items.map((item) =>
        item.type === 'visit' ? (
          <Row
            key={item.visit.id}
            to={`/visits/${item.visit.id}`}
            date={labels.date(item.date)}
            title={titled(item, item.visit.clinic?.name ?? t('clinics.none'))}
            amount={<CurrencyTotals totals={item.visit.totalsByCurrency} />}
          >
            <TreatmentSummary treatments={item.visit.treatments} />
          </Row>
        ) : (
          <Row
            key={item.expense.id}
            to={`/expenses/${item.expense.id}/edit`}
            state={state}
            date={labels.date(item.date)}
            title={titled(item, labels.category(item.expense.category))}
            amount={<MoneyText amount={item.expense.amount} currency={item.expense.currency} />}
          >
            {[t('overview.expense'), item.expense.description].filter(Boolean).join(' · ')}
          </Row>
        ),
      )}
    </ul>
  );
}

function Row({
  to,
  state,
  date,
  title,
  amount,
  children,
}: {
  to: string;
  state?: unknown;
  date: string;
  title: string;
  amount: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="border-b border-border">
      <Link
        to={to}
        state={state}
        className="grid grid-cols-[1fr_auto] gap-x-4 px-2 py-3 hover:bg-card md:grid-cols-[8rem_1fr_auto]"
      >
        <span className="col-span-2 text-sm text-muted-foreground md:col-span-1 md:pt-0.5">
          {date}
        </span>
        <span className="min-w-0">
          <span className="block font-semibold wrap-anywhere">{title}</span>
          <span className="block text-sm text-muted-foreground">{children}</span>
        </span>
        <span className="text-right font-medium">{amount}</span>
      </Link>
    </li>
  );
}
