import { MAX_LENGTH } from '@toothwallet/domain';
import { dentalHistoryExportSchema, EXPORT_FORMATS, type ExportFormat } from '@toothwallet/shared';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { FormDialog, useCloseRoute } from '@/components/route-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { FamilyState } from '@/features/family/family-state';
import { OneMemberSelect } from '@/features/family/member-select';
import { ownerId, useEveryone } from '@/features/family/use-members';
import { api } from '@/lib/api-client';
import { today } from '@/lib/format';
import { saveFile } from '@/lib/save-file';
import { useSettings } from '@/lib/settings';

export function Component() {
  const { t } = useTranslation();
  const close = useCloseRoute('/settings');

  return (
    <FormDialog title={t('exports.title')} description={t('exports.description')} onClose={close}>
      <FamilyState>{(family) => <ExportForm owner={ownerId(family)} close={close} />}</FamilyState>
    </FormDialog>
  );
}

function ExportForm({ owner, close }: { owner: string; close: () => void }) {
  const { t } = useTranslation();
  const id = useId();
  const [chosenMember, setChosenMember] = useState(useSearchParams()[0].get('memberId'));
  const memberId = chosenMember ?? owner;
  const { isShared } = useEveryone();
  const { language } = useSettings();
  const [range, setRange] = useState({ from: '', to: '' });
  const [includes, setIncludes] = useState({ includeExpenses: true, includeNotes: false });
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [name, setName] = useState('');

  const create = useMutation({
    mutationFn: async () => {
      const path = '/exports/dental-history';
      const query = { memberId, ...range, ...includes };
      const history = await api.get(path, dentalHistoryExportSchema, { ...query, format: 'json' });
      const isEmpty = history.visits.length === 0 && !history.otherExpenses?.length;
      if (!isEmpty) {
        const file =
          format === 'pdf'
            ? await api.download(path, { ...query, format, name, language })
            : new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
        saveFile(file, `toothwallet-history-${today()}.${format}`);
      }
      return { isEmpty };
    },
    onSuccess: ({ isEmpty }) => {
      if (!isEmpty) close();
    },
  });

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (!create.isPending) create.mutate();
      }}
    >
      {isShared && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-member`}>{t('family.member')}</Label>
          <OneMemberSelect id={`${id}-member`} value={memberId} onValueChange={setChosenMember} />
        </div>
      )}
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
              onCheckedChange={(checked) => setIncludes({ ...includes, [name]: checked === true })}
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
  );
}
