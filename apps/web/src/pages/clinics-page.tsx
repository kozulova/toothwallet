import type { ClinicDto } from '@toothwallet/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { ItemMenu } from '@/components/list-parts';
import { CurrencyTotals } from '@/components/money';
import { PageHeader } from '@/components/page-header';
import { FormDialog, useReturnState } from '@/components/route-dialog';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useClinics, useDeleteClinic } from '@/features/clinics/api';

const SEARCH_FROM = 10;

export function Component() {
  const { t } = useTranslation();
  const clinics = useClinics();
  const state = useReturnState();
  const [search, setSearch] = useState('');
  const [deleted, setDeleted] = useState<ClinicDto>();
  const shown = clinics.data?.filter(({ name }) =>
    name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const addClinic = (
    <Button asChild>
      <Link to="/clinics/new" state={state}>
        {t('actions.addClinic')}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title={t('sections.clinics.title')} actions={addClinic} />

      {clinics.data && clinics.data.length >= SEARCH_FROM && (
        <Input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('clinics.search')}
          aria-label={t('clinics.search')}
          className="mb-6 max-w-sm"
        />
      )}

      {clinics.isPending ? (
        <LoadingRows className="h-40" />
      ) : clinics.isError || !shown ? (
        <ErrorState onRetry={() => void clinics.refetch()} />
      ) : clinics.data.length === 0 ? (
        <EmptyState description={t('clinics.empty')} actions={addClinic} />
      ) : shown.length === 0 ? (
        <EmptyState description={t('clinics.noResults')} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((clinic) => (
            <li key={clinic.id}>
              <ClinicCard clinic={clinic} onDelete={() => setDeleted(clinic)} />
            </li>
          ))}
        </ul>
      )}

      {deleted && <DeleteClinic clinic={deleted} onClose={() => setDeleted(undefined)} />}
      <Outlet />
    </>
  );
}

function ClinicCard({ clinic, onDelete }: { clinic: ClinicDto; onDelete: () => void }) {
  const { t } = useTranslation();
  const state = useReturnState();

  return (
    <article className="flex h-full flex-col gap-4 rounded-lg bg-card p-4 lg:p-6">
      <div className="flex items-start justify-between gap-2">
        <h2 className="pt-2 font-semibold wrap-anywhere">{clinic.name}</h2>
        <ItemMenu label={clinic.name}>
          <DropdownMenuItem asChild>
            <Link to={`/clinics/${clinic.id}/edit`} state={state}>
              {t('clinics.edit')}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            {t('clinics.delete')}
          </DropdownMenuItem>
        </ItemMenu>
      </div>
      {(clinic.address ?? clinic.phone ?? clinic.notes) && (
        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
          {clinic.address && <p className="whitespace-pre-line">{clinic.address}</p>}
          {clinic.phone && (
            <a href={`tel:${clinic.phone.replace(/[^\d+]/g, '')}`} className="self-start underline">
              {clinic.phone}
            </a>
          )}
          {clinic.notes && <p className="whitespace-pre-line">{clinic.notes}</p>}
        </div>
      )}
      <div className="mt-auto flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">
          {t('visits.count', { count: clinic.visitCount })}
        </p>
        {clinic.totalsByCurrency.length > 0 ? (
          <CurrencyTotals totals={clinic.totalsByCurrency} className="font-semibold" />
        ) : (
          <p className="text-sm text-muted-foreground">{t('expenses.none')}</p>
        )}
      </div>
      {clinic.visitCount > 0 && (
        <Link
          to={`/history?clinicId=${clinic.id}`}
          className="self-start text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {t('clinics.viewVisits')}
          <span className="sr-only">: {clinic.name}</span>
        </Link>
      )}
    </article>
  );
}

/** A clinic in use cannot be deleted. The dialog says why instead of asking. */
function DeleteClinic({ clinic, onClose }: { clinic: ClinicDto; onClose: () => void }) {
  const { t } = useTranslation();
  const remove = useDeleteClinic();
  const { visitCount, expenseCount, name } = clinic;

  if (visitCount > 0 || expenseCount > 0) {
    const uses = [
      visitCount > 0 && t('visits.count', { count: visitCount }),
      expenseCount > 0 && t('expenses.count', { count: expenseCount }),
    ]
      .filter(Boolean)
      .join(` ${t('and')} `);

    return (
      <FormDialog
        title={t('clinics.inUseTitle', { name })}
        description={t('clinics.inUse', { uses })}
        onClose={onClose}
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t('actions.close')}
          </Button>
          <Button asChild>
            {visitCount > 0 ? (
              <Link to={`/history?clinicId=${clinic.id}`}>{t('clinics.viewVisits')}</Link>
            ) : (
              <Link to={`/expenses?clinicId=${clinic.id}`}>{t('clinics.viewExpenses')}</Link>
            )}
          </Button>
        </div>
      </FormDialog>
    );
  }

  return (
    <ConfirmDialog
      title={t('clinics.deleteTitle', { name })}
      description={t('cannotUndo')}
      confirmLabel={t('clinics.delete')}
      onClose={onClose}
      onConfirm={async () => {
        await remove.mutateAsync(clinic);
        toast.success(t('clinics.deleted'));
        onClose();
      }}
    />
  );
}
