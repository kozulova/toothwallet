import type { FamilyDto, FamilyMemberDto } from '@toothwallet/shared';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { toast } from 'sonner';

import { ItemMenu } from '@/components/list-parts';
import { PageHeader } from '@/components/page-header';
import { useReturnState } from '@/components/route-dialog';
import { EmptyState, ErrorState, LoadingRows } from '@/components/states';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useArchivedMembers, useFamily, useRestoreMember } from '@/features/family/api';
import { ArchiveMember } from '@/features/family/archive-member';
import { MemberAvatar } from '@/features/family/member-avatar';
import { memberName, useMemberLabels } from '@/features/family/use-member-labels';

export function Component() {
  const { t } = useTranslation();
  const family = useFamily();
  const state = useReturnState();
  const [archiving, setArchiving] = useState<FamilyMemberDto>();
  const addMember = (
    <Button asChild>
      <Link to="/family/new" state={state}>
        {t('actions.addMember')}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t('sections.family.title')}
        subtitle={family.data?.name}
        actions={
          <>
            {family.data && (
              <Button asChild variant="outline">
                <Link to="/family/name" state={state}>
                  {t('family.rename')}
                </Link>
              </Button>
            )}
            {addMember}
          </>
        }
      />

      {family.data ? (
        <div className="flex flex-col gap-10">
          <Members family={family.data} onArchive={setArchiving} />
          <ArchivedMembers />
        </div>
      ) : family.isError ? (
        <ErrorState onRetry={() => void family.refetch()} />
      ) : (
        <LoadingRows className="h-20" />
      )}

      {archiving && <ArchiveMember member={archiving} onClose={() => setArchiving(undefined)} />}
      <Outlet />
    </>
  );
}

function Members({
  family,
  onArchive,
}: {
  family: FamilyDto;
  onArchive: (member: FamilyMemberDto) => void;
}) {
  const { t } = useTranslation();
  const owner = family.members.filter(({ relationship }) => relationship === 'self');
  const others = family.members.filter(({ relationship }) => relationship !== 'self');

  return (
    <>
      <Section title={t('family.you')}>
        <MemberList members={owner} />
      </Section>
      <Section title={t('family.members')}>
        {others.length === 0 ? (
          <EmptyState description={t('family.empty')} />
        ) : (
          <MemberList members={others} onArchive={onArchive} />
        )}
      </Section>
    </>
  );
}

function MemberList({
  members,
  onArchive,
}: {
  members: FamilyMemberDto[];
  onArchive?: (member: FamilyMemberDto) => void;
}) {
  const { t } = useTranslation();
  const labels = useMemberLabels();
  const state = useReturnState();

  return (
    <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {members.map((member) => (
        <li key={member.id} className="flex items-center gap-3 rounded-lg bg-card p-4">
          <MemberAvatar member={member} />
          <div className="min-w-0 grow">
            <Link
              to={`/family/${member.id}`}
              className="flex min-h-6 font-semibold wrap-anywhere underline-offset-4 hover:underline"
            >
              {memberName(member)}
            </Link>
            <p className="text-sm text-muted-foreground">
              {[labels.relationship(member), labels.age(member)].filter(Boolean).join(' · ')}
            </p>
          </div>
          <ItemMenu label={memberName(member)}>
            <DropdownMenuItem asChild>
              <Link to={`/family/${member.id}/edit`} state={state}>
                {onArchive ? t('family.edit') : t('family.editOwn')}
              </Link>
            </DropdownMenuItem>
            {onArchive && (
              <DropdownMenuItem onSelect={() => onArchive(member)}>
                {t('family.archive')}
              </DropdownMenuItem>
            )}
          </ItemMenu>
        </li>
      ))}
    </ul>
  );
}

/** Left out while nobody is archived. */
function ArchivedMembers() {
  const { t } = useTranslation();
  const archived = useArchivedMembers();
  const restore = useRestoreMember();
  const labels = useMemberLabels();
  if (!archived.isError && !archived.data?.length) return null;

  async function handleRestore(member: FamilyMemberDto): Promise<void> {
    if (restore.isPending) return;
    try {
      await restore.mutateAsync(member);
      toast.success(t('family.restored', { name: memberName(member) }));
    } catch {
      toast.error(t('states.actionFailed'));
    }
  }

  return (
    <Section title={t('family.archivedTitle')} help={t('family.archivedHelp')}>
      {archived.data ? (
        <ul className="max-w-xl divide-y divide-border border-y border-border">
          {archived.data.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere">{memberName(member)}</p>
                <p className="text-sm text-muted-foreground">{labels.relationship(member)}</p>
              </div>
              <Button
                variant="outline"
                aria-disabled={restore.isPending}
                aria-label={t('family.restoreNamed', { name: memberName(member) })}
                onClick={() => void handleRestore(member)}
              >
                {t('family.restore')}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <ErrorState onRetry={() => void archived.refetch()} />
      )}
    </Section>
  );
}

function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {help && <p className="mt-1 text-sm text-muted-foreground">{help}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}
