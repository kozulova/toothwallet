import type { FamilyMemberDto } from '@toothwallet/shared';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import { PageHeader } from '@/components/page-header';
import { useReturnState } from '@/components/route-dialog';
import { Button } from '@/components/ui/button';
import { useMember } from '@/features/family/api';
import { ArchiveMember } from '@/features/family/archive-member';
import { memberName, useMemberLabels } from '@/features/family/use-member-labels';
import { RecordState } from '@/features/system/record-state';
import { useLabels } from '@/hooks/use-labels';

export function Component() {
  const { t } = useTranslation();
  const { id = '' } = useParams();

  return (
    <RecordState
      query={useMember(id)}
      title={t('family.member')}
      missing={t('family.missing')}
      missingAction={
        <Button asChild variant="outline">
          <Link to="/family">{t('family.backToFamily')}</Link>
        </Button>
      }
    >
      {(member) => <MemberDetails member={member} />}
    </RecordState>
  );
}

function MemberDetails({ member }: { member: FamilyMemberDto }) {
  const { t } = useTranslation();
  const { date } = useLabels();
  const labels = useMemberLabels();
  const state = useReturnState();
  const navigate = useNavigate();
  const recordsId = useId();
  const [isArchiving, setArchiving] = useState(false);
  const isOwner = member.relationship === 'self';

  return (
    <>
      <PageHeader
        title={memberName(member)}
        subtitle={labels.relationship(member)}
        backTo={{ to: '/family', label: t('sections.family.title') }}
        actions={
          <>
            <Button asChild variant="outline">
              <Link to={`/family/${member.id}/edit`} state={state}>
                {isOwner ? t('family.editOwn') : t('family.edit')}
              </Link>
            </Button>
            {!isOwner && (
              <Button variant="ghost" onClick={() => setArchiving(true)}>
                {t('family.archive')}
              </Button>
            )}
          </>
        }
      />
      <dl>
        <dt className="text-sm text-muted-foreground">{t('family.dateOfBirth')}</dt>
        <dd>
          {member.dateOfBirth
            ? `${date(member.dateOfBirth)} (${labels.age(member)})`
            : t('family.noDateOfBirth')}
        </dd>
      </dl>
      <nav aria-labelledby={recordsId} className="mt-10">
        <h2 id={recordsId} className="mb-3 text-lg font-semibold">
          {t('family.records')}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {(
            [
              ['/history', t('clinics.viewVisits')],
              ['/history/teeth', t('teeth.chart')],
              ['/history/files', t('history.files')],
              ['/expenses', t('clinics.viewExpenses')],
              ['/settings/export', t('exports.title')],
            ] as const
          ).map(([path, label]) => (
            <li key={path}>
              <Button asChild variant="outline">
                <Link to={`${path}?memberId=${member.id}`} state={state}>
                  {label}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </nav>
      {isArchiving && (
        <ArchiveMember
          member={member}
          onClose={() => setArchiving(false)}
          onArchived={() => void navigate('/family', { replace: true })}
        />
      )}
    </>
  );
}
