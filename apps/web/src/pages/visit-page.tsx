import type { VisitDetailDto } from '@toothwallet/shared';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import { CurrencyTotals, MoneyText } from '@/components/money';
import { PageHeader } from '@/components/page-header';
import { useReturnState } from '@/components/route-dialog';
import { Button } from '@/components/ui/button';
import { memberName } from '@/features/family/use-member-labels';
import { useMemberName } from '@/features/family/use-members';
import { AddFilesDialog } from '@/features/files/add-files-dialog';
import { FileList } from '@/features/files/file-list';
import { AgentLabel } from '@/features/system/agent-label';
import { RecordState } from '@/features/system/record-state';
import { ToothChart } from '@/features/teeth/tooth-chart';
import { useVisit } from '@/features/visits/api';
import { DeleteVisit } from '@/features/visits/delete-visit';
import { useLabels } from '@/hooks/use-labels';

export function Component() {
  const { t } = useTranslation();
  const { id = '' } = useParams();

  return (
    <RecordState
      query={useVisit(id)}
      title={t('visits.untitled')}
      missing={t('visits.missing')}
      missingAction={
        <Button asChild variant="outline">
          <Link to="/history">{t('visits.backToHistory')}</Link>
        </Button>
      }
    >
      {(visit) => <VisitDetails visit={visit} />}
    </RecordState>
  );
}

function VisitDetails({ visit }: { visit: VisitDetailDto }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const nameOfMember = useMemberName();
  const navigate = useNavigate();
  const [isDeleting, setDeleting] = useState(false);
  const teeth = [...new Set(visit.treatments.flatMap(({ toothNumbers }) => toothNumbers))].sort(
    (a, b) => a - b,
  );

  return (
    <>
      <PageHeader
        title={labels.date(visit.visitDate)}
        subtitle={[
          nameOfMember(visit.member),
          visit.clinic?.name ?? t('clinics.none'),
          visit.dentist?.name,
        ]
          .filter(Boolean)
          .join(' · ')}
        backTo={{ to: '/history', label: t('sections.history.title') }}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to={`/visits/${visit.id}/edit`}>{t('visits.edit')}</Link>
            </Button>
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleting(true)}
            >
              {t('actions.delete')}
            </Button>
          </>
        }
      />

      {visit.member.isArchived && (
        <p className="mb-8 rounded-md bg-card px-4 py-3 text-sm">
          {t('family.archivedNote', { name: memberName(visit.member) })}
        </p>
      )}
      <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex flex-col gap-10">
          <Information visit={visit} />
          <Section title={t('visits.treatments')}>
            {visit.treatments.length === 0 ? (
              <p className="text-muted-foreground">{t('visits.noTreatmentsRecorded')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {visit.treatments.map((treatment) => (
                  <li key={treatment.id} className="py-3 first:pt-0">
                    <p className="font-semibold">{labels.treatment(treatment.type)}</p>
                    {treatment.description && (
                      <p className="wrap-anywhere">{treatment.description}</p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {treatment.toothNumbers.map(labels.tooth).join('; ') || t('visits.noTooth')}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {teeth.length > 0 && (
            <Section title={t('visits.treatedTeeth')}>
              <ToothChart mode="readonly" label={t('visits.treatedTeeth')} selected={teeth} />
            </Section>
          )}
        </div>
        <div className="flex flex-col gap-10">
          <Expenses visit={visit} />
          {visit.notes && (
            <Section title={t('fields.notes')}>
              <p className="max-w-[65ch] wrap-anywhere whitespace-pre-line">{visit.notes}</p>
            </Section>
          )}
          <Files visit={visit} />
        </div>
      </div>

      {isDeleting && (
        <DeleteVisit
          visit={visit}
          onClose={() => setDeleting(false)}
          onDeleted={() => void navigate('/history', { replace: true })}
        />
      )}
    </>
  );
}

/** Details that the title does not already show. */
function Information({ visit: { clinic, dentist, source } }: { visit: VisitDetailDto }) {
  const { t } = useTranslation();
  if (!clinic?.address && !clinic?.phone && !dentist?.specialty && source !== 'mcp') return null;

  return (
    <Section title={t('visits.information')}>
      <div className="flex flex-col gap-1">
        {dentist?.specialty && (
          <p>
            {dentist.name}, {dentist.specialty}
          </p>
        )}
        {clinic?.address && <p className="whitespace-pre-line">{clinic.address}</p>}
        {clinic?.phone && (
          <a href={`tel:${clinic.phone.replace(/[^\d+]/g, '')}`} className="self-start underline">
            {clinic.phone}
          </a>
        )}
        <AgentLabel source={source} />
      </div>
    </Section>
  );
}

function Expenses({ visit }: { visit: VisitDetailDto }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const state = useReturnState();
  if (visit.member.isArchived && visit.expenses.length === 0) return null;

  return (
    <Section title={t('sections.expenses.title')}>
      {visit.expenses.length > 0 && (
        <>
          <CurrencyTotals
            totals={visit.totalsByCurrency}
            className="text-[28px]/[34px] font-semibold"
          />
          <ul className="my-3 divide-y divide-border border-y border-border">
            {visit.expenses.map((expense) => (
              <li key={expense.id}>
                <Link
                  to={`/expenses/${expense.id}/edit`}
                  state={state}
                  className="flex min-h-14 items-center justify-between gap-3 py-2 hover:bg-card"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{labels.category(expense.category)}</span>
                    <span className="block text-sm text-muted-foreground wrap-anywhere">
                      {[labels.date(expense.paymentDate), expense.description]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <MoneyText
                    amount={expense.amount}
                    currency={expense.currency}
                    className="shrink-0 text-sm"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {!visit.member.isArchived && (
        <Button asChild variant="outline">
          <Link to={`/expenses/new?visitId=${visit.id}`} state={state}>
            {t('actions.addExpense')}
          </Link>
        </Button>
      )}
    </Section>
  );
}

function Files({ visit }: { visit: VisitDetailDto }) {
  const { t } = useTranslation();
  const [isAdding, setAdding] = useState(false);
  if (visit.member.isArchived && visit.attachments.length === 0) return null;

  return (
    <Section title={t('files.title')}>
      {visit.attachments.length > 0 && (
        <div className="mb-3">
          <FileList files={visit.attachments} within="visit" />
        </div>
      )}
      {!visit.member.isArchived && (
        <Button variant="outline" onClick={() => setAdding(true)}>
          {t('files.add')}
        </Button>
      )}
      {isAdding && <AddFilesDialog link={{ visitId: visit.id }} onClose={() => setAdding(false)} />}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
