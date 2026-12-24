import type { AttachmentDto } from '@toothwallet/shared';
import { FileText } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { ItemMenu } from '@/components/list-parts';
import { useReturnState } from '@/components/route-dialog';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useMemberName } from '@/features/family/use-members';
import { useLabels } from '@/hooks/use-labels';
import { formatFileSize, localDay } from '@/lib/format';

import { useDeleteFile } from './api';
import { EditFileDialog } from './edit-file-dialog';
import { downloadFile, openFile, usePreview } from './file-content';
import { FileName } from './file-name';

interface FileListProps {
  files: readonly AttachmentDto[];
  /** What the page is about, so that its own link is not repeated. */
  within?: 'visit' | 'expense';
}

/** Stored files, with everything that can be done with them. */
export function FileList({ files, within }: FileListProps) {
  const [edited, setEdited] = useState<AttachmentDto>();
  const [deleted, setDeleted] = useState<AttachmentDto>();

  return (
    <>
      <ul className="divide-y divide-border border-y border-border">
        {files.map((file) => (
          <FileRow
            key={file.id}
            file={file}
            within={within}
            onEdit={() => setEdited(file)}
            onDelete={() => setDeleted(file)}
          />
        ))}
      </ul>
      {edited && <EditFileDialog file={edited} onClose={() => setEdited(undefined)} />}
      {deleted && <DeleteFile file={deleted} onClose={() => setDeleted(undefined)} />}
    </>
  );
}

function FileRow({
  file,
  within,
  onEdit,
  onDelete,
}: {
  file: AttachmentDto;
  within: FileListProps['within'];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const run = (action: typeof openFile) => () =>
    void action(file).catch(() => toast.error(t('files.loadFailed', { name: file.fileName })));
  const nameOfMember = useMemberName();
  const details = [
    !within && nameOfMember(file.member),
    labels.attachmentKind(file.kind),
    formatFileSize(file.size),
    !within && t('files.addedOn', { date: labels.date(localDay(file.createdAt)) }),
    within === 'visit' && file.expenseId && t('files.fromExpense'),
  ];

  return (
    <li className="flex items-center gap-3 py-2">
      <Thumbnail file={file} />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={run(openFile)}
          aria-label={t('files.openNamed', { name: file.fileName })}
          className="flex min-h-6 max-w-full text-left font-medium underline-offset-4 hover:underline"
        >
          <FileName name={file.fileName} />
        </button>
        <p className="text-sm text-muted-foreground">
          {details.filter(Boolean).join(' · ')}
          {!within && <LinkedRecord file={file} />}
        </p>
      </div>
      <ItemMenu label={file.fileName}>
        <DropdownMenuItem onSelect={run(openFile)}>{t('files.open')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={run(downloadFile)}>{t('files.download')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={onEdit}>{t('files.edit')}</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          {t('files.delete')}
        </DropdownMenuItem>
      </ItemMenu>
    </li>
  );
}

function Thumbnail({ file }: { file: AttachmentDto }) {
  const frame = 'flex size-12 shrink-0 items-center justify-center rounded-md bg-accent';
  if (file.mimeType === 'application/pdf') {
    return (
      <span className={frame}>
        <FileText aria-hidden size={24} className="text-muted-foreground" />
      </span>
    );
  }
  return <Picture file={file} className={frame} />;
}

function Picture({ file, className }: { file: AttachmentDto; className: string }) {
  const image = useRef<HTMLImageElement>(null);
  const picture = usePreview(file, image);

  useEffect(() => {
    if (!picture || !image.current) return;
    const url = URL.createObjectURL(picture);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [picture]);

  return <img ref={image} alt="" className={`${className} object-cover`} />;
}

function LinkedRecord({ file: { visitId, expenseId } }: { file: AttachmentDto }) {
  const { t } = useTranslation();
  const state = useReturnState();
  const link = (to: string, text: ReactNode) => (
    <Link to={to} state={state} className="underline">
      {text}
    </Link>
  );

  return (
    <>
      {' · '}
      {visitId
        ? link(`/visits/${visitId}`, t('files.visit'))
        : expenseId
          ? link(`/expenses/${expenseId}/edit`, t('files.expense'))
          : t('files.notLinked')}
    </>
  );
}

function DeleteFile({ file, onClose }: { file: AttachmentDto; onClose: () => void }) {
  const { t } = useTranslation();
  const remove = useDeleteFile();

  return (
    <ConfirmDialog
      title={t('files.deleteTitle', { name: file.fileName })}
      description={t('cannotUndo')}
      confirmLabel={t('files.delete')}
      onClose={onClose}
      onConfirm={async () => {
        await remove.mutateAsync(file);
        toast.success(t('files.deleted'));
        onClose();
      }}
    />
  );
}
