import type { FamilyMemberDto } from '@toothwallet/shared';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/confirm-dialog';

import { useArchiveMember } from './api';
import { memberName } from './use-member-labels';

interface ArchiveMemberProps {
  member: FamilyMemberDto;
  onClose: () => void;
  onArchived?: () => void;
}

export function ArchiveMember({ member, onClose, onArchived = onClose }: ArchiveMemberProps) {
  const { t } = useTranslation();
  const archive = useArchiveMember();
  const name = memberName(member);

  return (
    <ConfirmDialog
      title={t('family.archiveTitle', { name })}
      description={t('family.archiveHelp')}
      confirmLabel={t('family.archive')}
      onClose={onClose}
      onConfirm={async () => {
        await archive.mutateAsync(member);
        toast.success(t('family.archived', { name }));
        onArchived();
      }}
    />
  );
}
