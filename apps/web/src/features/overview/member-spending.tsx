import type { DashboardDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { CurrencyTotals } from '@/components/money';
import { useEveryone, useMemberName } from '@/features/family/use-members';

/** What was spent for each person. Not sorted by amount: that would rank currencies. */
export function MemberSpending({
  totals,
  search,
}: {
  totals: DashboardDto['byMember'];
  /** The period, for the links to the expenses. */
  search: Record<string, string>;
}) {
  const { t } = useTranslation();
  const nameOfMember = useMemberName();
  const { everyone } = useEveryone();
  const rows = everyone
    .map(({ id, firstName, lastName, archivedAt }) => ({
      member: { id, firstName, lastName, isArchived: archivedAt !== null },
      totals: totals.filter(({ member }) => member.id === id),
    }))
    // Archived members only matter for what they have.
    .filter((row) => !row.member.isArchived || row.totals.length > 0);

  return (
    <ul>
      {rows.map(({ member, totals: own }) => (
        <li key={member.id} className="border-b border-border">
          <Link
            to={`/expenses?${new URLSearchParams({ ...search, memberId: member.id })}`}
            className="flex min-h-14 items-center justify-between gap-4 px-2 py-2 hover:bg-card"
          >
            <span className="min-w-0 font-semibold wrap-anywhere">{nameOfMember(member)}</span>
            {own.length > 0 ? (
              <CurrencyTotals totals={own} className="shrink-0 text-right font-medium" />
            ) : (
              <span className="shrink-0 text-sm text-muted-foreground">{t('expenses.none')}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
