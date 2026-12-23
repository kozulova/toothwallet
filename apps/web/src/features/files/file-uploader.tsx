import {
  ATTACHMENT_KINDS,
  ATTACHMENT_MIME_TYPES,
  type AttachmentKind,
  FILE_EXTENSIONS,
} from '@toothwallet/domain';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { type DragEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { useLabels } from '@/hooks/use-labels';
import { formatFileSize } from '@/lib/format';
import { cn } from '@/lib/utils';

import { FileName } from './file-name';
import type { Upload, Uploads } from './uploads';

const ACCEPT = [
  ...ATTACHMENT_MIME_TYPES,
  ...Object.values(FILE_EXTENSIONS).flatMap((names) => names.map((name) => `.${name}`)),
].join(',');

/** Chooses files and shows what happens to each. The parent decides when they are sent. */
export function FileUploader({ uploads }: { uploads: Uploads }) {
  const { t } = useTranslation();
  const helpId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isDropTarget, setDropTarget] = useState(false);

  const accept = (files: FileList | null) => void uploads.add([...(files ?? [])]);
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDropTarget(false);
    accept(event.dataTransfer.files);
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDropTarget(true);
        }}
        onDragLeave={() => setDropTarget(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-dashed border-input p-4',
          isDropTarget && 'border-primary bg-primary-soft',
        )}
      >
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={ACCEPT}
          onChange={(event) => {
            accept(event.target.files);
            // Choosing the same file again must work too.
            event.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          aria-describedby={helpId}
          onClick={() => input.current?.click()}
        >
          {t('files.choose')}
        </Button>
        <p id={helpId} className="min-w-0 flex-1 basis-48 text-sm text-muted-foreground">
          {t('files.help')}
        </p>
      </div>
      {uploads.uploads.length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {uploads.uploads.map((upload) => (
            <UploadRow
              key={upload.key}
              upload={upload}
              onKindChange={(kind) => uploads.setKind(upload.key, kind)}
              onRemove={() => uploads.remove(upload.key)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function UploadRow({
  upload: { file, kind, status, progress, problem },
  onKindChange,
  onRemove,
}: {
  upload: Upload;
  onKindChange: (kind: AttachmentKind) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const canChange = status === 'ready' || status === 'failed';
  const isWrong = status === 'failed' || status === 'rejected';

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-40">
        <FileName name={file.name} className="font-medium" />
        <p role="status" className={cn('text-sm', isWrong && 'text-destructive')}>
          {isWrong && <CircleAlert aria-hidden size={16} className="mr-1.5 inline align-[-3px]" />}
          {status === 'uploaded' && (
            <CircleCheck
              aria-hidden
              size={16}
              className="mr-1.5 inline align-[-3px] text-success"
            />
          )}
          {problem ? t(`files.problems.${problem}`) : t(`files.status.${status}`)}
          {status === 'ready' && ` · ${formatFileSize(file.size)}`}
        </p>
        {status === 'uploading' && (
          <div
            role="progressbar"
            aria-label={t('files.progress', { name: file.name })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-accent"
          >
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
      </div>
      {canChange && (
        <div className="w-40">
          <NativeSelect
            aria-label={t('files.kindOf', { name: file.name })}
            value={kind}
            onChange={(event) => onKindChange(event.target.value as AttachmentKind)}
          >
            {ATTACHMENT_KINDS.map((name) => (
              <option key={name} value={name}>
                {labels.attachmentKind(name)}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      {(canChange || status === 'rejected') && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('files.remove', { name: file.name })}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      )}
    </li>
  );
}
