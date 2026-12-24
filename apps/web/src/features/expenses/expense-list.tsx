import type { ExpenseDto } from '@toothwallet/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { ItemMenu } from '@/components/list-parts';
import { MoneyText } from '@/components/money';
import { useReturnState } from '@/components/route-dialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useEveryone, useMemberName } from '@/features/family/use-members';
import { useLabels } from '@/hooks/use-labels';
import { formatMoney } from '@/lib/format';

import { useDeleteExpense } from './api';

/** A table from 768 px, cards below. */
export function ExpenseList({ expenses }: { expenses: ExpenseDto[] }) {
  const [deleted, setDeleted] = useState<ExpenseDto>();

  return (
    <>
      <ExpenseTable expenses={expenses} onDelete={setDeleted} />
      <ul className="flex flex-col gap-3 md:hidden">
        {expenses.map((expense) => (
          <li key={expense.id}>
            <ExpenseCard expense={expense} onDelete={setDeleted} />
          </li>
        ))}
      </ul>
      {deleted && <DeleteExpense expense={deleted} onClose={() => setDeleted(undefined)} />}
    </>
  );
}

interface ItemProps {
  expense: ExpenseDto;
  onDelete: (expense: ExpenseDto) => void;
}

function ExpenseTable({
  expenses,
  onDelete,
}: {
  expenses: ExpenseDto[];
  onDelete: ItemProps['onDelete'];
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const nameOfMember = useMemberName();
  const { isShared } = useEveryone();
  const heading = 'py-2 pr-4 font-medium text-muted-foreground';

  return (
    <table className="hidden w-full text-left text-sm md:table">
      <caption className="sr-only">{t('sections.expenses.title')}</caption>
      <thead className="border-b border-border">
        <tr>
          <th scope="col" className={heading}>
            {t('fields.date')}
          </th>
          {isShared && (
            <th scope="col" className={heading}>
              {t('family.member')}
            </th>
          )}
          <th scope="col" className={heading}>
            {t('expenses.category')}
          </th>
          <th scope="col" className={heading}>
            {t('fields.description')}
          </th>
          <th scope="col" className={heading}>
            {t('expenses.clinicOrVisit')}
          </th>
          <th scope="col" className={`${heading} text-right`}>
            {t('expenses.amount')}
          </th>
          <th scope="col" className={heading}>
            {t('expenses.currency')}
          </th>
          <th scope="col" className="w-10">
            <span className="sr-only">{t('actions.title')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {expenses.map((expense) => (
          <tr key={expense.id} className="relative border-b border-border hover:bg-card">
            <td className="py-3 pr-4 whitespace-nowrap">{labels.date(expense.paymentDate)}</td>
            {isShared && (
              <td className="max-w-40 py-3 pr-4 wrap-anywhere">{nameOfMember(expense.member)}</td>
            )}
            <td className="py-3 pr-4">
              <EditLink expense={expense} />
            </td>
            <td className="max-w-56 py-3 pr-4 wrap-anywhere">{expense.description ?? '–'}</td>
            <td className="py-3 pr-4">
              <Origin expense={expense} />
            </td>
            <td className="py-3 pr-4 text-right font-semibold whitespace-nowrap">
              <MoneyText amount={expense.amount} currency={expense.currency} withCode={false} />
            </td>
            <td className="py-3 pr-4">{expense.currency}</td>
            <td className="relative z-1 text-right">
              <ExpenseMenu expense={expense} onDelete={onDelete} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ExpenseCard({ expense, onDelete }: ItemProps) {
  const labels = useLabels();
  const nameOfMember = useMemberName();

  return (
    <article className="relative rounded-lg bg-card p-4 pr-2 hover:bg-accent">
      <div className="flex items-start justify-between gap-3 pr-2">
        <EditLink expense={expense} />
        <MoneyText
          amount={expense.amount}
          currency={expense.currency}
          className="text-right font-semibold"
        />
      </div>
      {expense.description && <p className="text-sm wrap-anywhere">{expense.description}</p>}
      <div className="flex items-end justify-between gap-2">
        <p className="pb-2 text-sm text-muted-foreground">
          {[labels.date(expense.paymentDate), nameOfMember(expense.member), expense.clinic?.name]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <div className="relative z-1">
          <ExpenseMenu expense={expense} onDelete={onDelete} />
        </div>
      </div>
    </article>
  );
}

/** Opens the expense. Covers its whole row or card. */
function EditLink({ expense }: { expense: ExpenseDto }) {
  const labels = useLabels();
  const state = useReturnState();

  return (
    <Link
      to={`/expenses/${expense.id}/edit`}
      state={state}
      preventScrollReset
      className="font-semibold after:absolute after:inset-0"
    >
      {labels.category(expense.category)}
    </Link>
  );
}

function Origin({ expense: { clinic, visit } }: { expense: ExpenseDto }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const parts = [
    clinic?.name,
    visit && t('expenses.visitOn', { date: labels.date(visit.visitDate) }),
  ].filter(Boolean);
  return parts.join(', ') || '–';
}

function ExpenseMenu({ expense, onDelete }: ItemProps) {
  const { t } = useTranslation();
  const labels = useLabels();
  const state = useReturnState();
  const label = `${labels.category(expense.category)}, ${labels.date(expense.paymentDate)}`;

  return (
    <ItemMenu label={label}>
      <DropdownMenuItem asChild>
        <Link to={`/expenses/${expense.id}/edit`} state={state} preventScrollReset>
          {t('expenses.edit')}
        </Link>
      </DropdownMenuItem>
      {expense.visit && (
        <DropdownMenuItem asChild>
          <Link to={`/visits/${expense.visit.id}`}>{t('expenses.viewVisit')}</Link>
        </DropdownMenuItem>
      )}
      <DropdownMenuItem variant="destructive" onSelect={() => onDelete(expense)}>
        {t('expenses.delete')}
      </DropdownMenuItem>
    </ItemMenu>
  );
}

function DeleteExpense({ expense, onClose }: { expense: ExpenseDto; onClose: () => void }) {
  const { t } = useTranslation();
  const remove = useDeleteExpense();
  const { attachmentCount, amount, currency } = expense;

  return (
    <ConfirmDialog
      title={t('expenses.deleteTitle', { amount: formatMoney(amount, currency) })}
      description={[
        attachmentCount > 0 && t('expenses.keepsFiles', { count: attachmentCount }),
        t('cannotUndo'),
      ]
        .filter(Boolean)
        .join(' ')}
      confirmLabel={t('expenses.delete')}
      onClose={onClose}
      onConfirm={async () => {
        await remove.mutateAsync(expense);
        toast.success(t('expenses.deleted'));
        onClose();
      }}
    />
  );
}
