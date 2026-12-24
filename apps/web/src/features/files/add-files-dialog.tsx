import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { FormDialog } from '@/components/route-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { FamilyState } from '@/features/family/family-state';
import { MemberSelect } from '@/features/family/member-select';
import { onlyMemberId } from '@/features/family/use-members';

import { FileUploader } from './file-uploader';
import { type UploadLink, useUploads } from './uploads';

/** Uploads files right away, for a visit or without a link. */
export function AddFilesDialog(props: { link?: UploadLink; onClose: () => void }) {
  return (
    <FamilyState>
      {(family) => <LoadedDialog {...props} onlyMember={onlyMemberId(family)} />}
    </FamilyState>
  );
}

function LoadedDialog({
  link,
  onlyMember = '',
  onClose,
}: {
  link?: UploadLink;
  onlyMember: string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const memberFieldId = useId();
  const [familyMemberId, setFamilyMemberId] = useState(onlyMember);
  const [lacksMember, setLacksMember] = useState(false);
  const uploads = useUploads();
  const [isSending, setSending] = useState(false);
  const hasFailed = uploads.uploads.some(({ status }) => status === 'failed');

  function close(): void {
    uploads.cancel();
    onClose();
  }

  async function send(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (isSending || !uploads.hasFilesToSend) return;
    if (!link && !familyMemberId) {
      setLacksMember(true);
      return;
    }
    setSending(true);
    const count = uploads.uploads.length;
    const notStored = await uploads.sendAll(link ?? { familyMemberId });
    setSending(false);
    const hasOthers = uploads.uploads.some(({ status }) => status === 'rejected');
    if (notStored.length > 0 || hasOthers) return;
    toast.success(t('files.added', { count }));
    onClose();
  }

  return (
    <FormDialog title={t('files.add')} onClose={close}>
      <form className="flex min-w-0 flex-col gap-6" onSubmit={(event) => void send(event)}>
        {!link && !onlyMember && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={memberFieldId}>{t('family.member')}</Label>
            <MemberSelect
              id={memberFieldId}
              value={familyMemberId}
              aria-invalid={lacksMember}
              aria-describedby={lacksMember ? `${memberFieldId}-note` : undefined}
              onChange={(event) => {
                setFamilyMemberId(event.target.value);
                setLacksMember(false);
              }}
            />
            {lacksMember && (
              <p role="alert" id={`${memberFieldId}-note`} className="text-sm text-destructive">
                {t('errors.familyMemberId.REQUIRED')}
              </p>
            )}
          </div>
        )}
        <FileUploader uploads={uploads} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            {isSending || uploads.hasFilesToSend ? t('actions.cancel') : t('actions.close')}
          </Button>
          <Button type="submit" aria-disabled={isSending || !uploads.hasFilesToSend}>
            {hasFailed ? t('actions.tryAgain') : t('files.upload')}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}
