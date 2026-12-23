import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { FormDialog } from '@/components/route-dialog';
import { Button } from '@/components/ui/button';

import { FileUploader } from './file-uploader';
import { type UploadLink, useUploads } from './uploads';

/** Uploads files right away, for a visit or without a link. */
export function AddFilesDialog({ link = {}, onClose }: { link?: UploadLink; onClose: () => void }) {
  const { t } = useTranslation();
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
    setSending(true);
    const count = uploads.uploads.length;
    const notStored = await uploads.sendAll(link);
    setSending(false);
    const hasOthers = uploads.uploads.some(({ status }) => status === 'rejected');
    if (notStored.length > 0 || hasOthers) return;
    toast.success(t('files.added', { count }));
    onClose();
  }

  return (
    <FormDialog title={t('files.add')} onClose={close}>
      <form className="flex min-w-0 flex-col gap-6" onSubmit={(event) => void send(event)}>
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
