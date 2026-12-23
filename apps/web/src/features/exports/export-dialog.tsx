import { MAX_LENGTH } from '@toothwallet/domain';
import { dentalHistoryExportSchema, EXPORT_FORMATS, type ExportFormat } from '@toothwallet/shared';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { api } from '@/lib/api-client';
import { today } from '@/lib/format';

export function Component() {
  const { t } = useTranslation();
  const close = useCloseRoute('/settings');
  const id = useId();
  const [range, setRange] = useState({ from: '', to: '' });
  const [includes, setIncludes] = useState({ includeExpenses: true, includeNotes: false });
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [name, setName] = useState('');

  const create = useMutation({
    mutationFn: async () => {
      const path = '/exports/dental-history';
      const query = { ...range, ...includes };
      const history = await api.get(path, dentalHistoryExportSchema, { ...query, format: 'json' });
      const isEmpty = history.visits.length === 0 && !history.otherExpenses?.length;
      if (!isEmpty) {
        const file =
          format === 'pdf'
            ? await api.download(path, { ...query, format, name })
            : new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
        save(file, format);
      }
      return { isEmpty };
    },
    onSuccess: ({ isEmpty }) => {
      if (!isEmpty) close();
    },
  });

  return (
    <FormDialog title={t('exports.title')} description={t('exports.description')} onClose={close}>
      <form
        className="flex flex-col gap-6"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (!create.isPending) create.mutate();
        }}
      >
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-3 text-sm font-medium">{t('exports.period')}</legend>
          {(['from', 'to'] as const).map((edge) => (
            <div key={edge} className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-${edge}`} className="font-normal">
                {t(`filters.${edge}`)}
              </Label>
              <Input
                id={`${id}-${edge}`}
                type="date"
                min={edge === 'to' ? range.from : undefined}
                max={edge === 'from' ? range.to : undefined}
                value={range[edge]}
                onChange={(event) => setRange({ ...range, [edge]: event.target.value })}
              />
            </div>
          ))}
        </fieldset>
        <div className="flex flex-col">
          {(['includeExpenses', 'includeNotes'] as const).map((name) => (
            <div key={name} className="flex items-center gap-3">
              <Checkbox
                id={`${id}-${name}`}
                checked={includes[name]}
                onCheckedChange={(checked) =>
                  setIncludes({ ...includes, [name]: checked === true })
                }
              />
              <Label
                htmlFor={`${id}-${name}`}
                className="flex min-h-11 grow items-center text-base font-normal"
              >
                {t(`exports.${name}`)}
              </Label>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-format`}>{t('exports.format')}</Label>
          <NativeSelect
            id={`${id}-format`}
            value={format}
            onChange={(event) => setFormat(event.target.value as ExportFormat)}
          >
            {EXPORT_FORMATS.map((value) => (
              <option key={value} value={value}>
                {t(`exports.formats.${value}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {format === 'pdf' && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-name`}>
              {t('exports.name')}
              <span className="font-normal text-muted-foreground">({t('forms.optional')})</span>
            </Label>
            <Input
              id={`${id}-name`}
              aria-describedby={`${id}-name-note`}
              value={name}
              maxLength={MAX_LENGTH.name}
              autoComplete="name"
              onChange={(event) => setName(event.target.value)}
            />
            <p id={`${id}-name-note`} className="text-sm text-muted-foreground">
              {t('exports.nameNote')}
            </p>
          </div>
        )}
        <p role="status" className="text-sm empty:hidden">
          {create.data?.isEmpty && t('exports.empty')}
          {create.isError && t('exports.failed')}
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" aria-disabled={create.isPending}>
            {create.isPending ? t('exports.creating') : t(`exports.create.${format}`)}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}

function save(file: Blob, format: ExportFormat): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `toothwallet-history-${today()}.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}
