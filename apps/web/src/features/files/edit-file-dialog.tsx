import { ATTACHMENT_KINDS, type AttachmentKind } from '@toothwallet/domain';
import type { AttachmentDto } from '@toothwallet/shared';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { FormDialog } from '@/components/route-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { MemberSelect } from '@/features/family/member-select';
import { useEveryone } from '@/features/family/use-members';
import { VisitCombobox } from '@/features/visits/visit-combobox';
import { useLabels } from '@/hooks/use-labels';

import { useUpdateFile } from './api';

/** Changes what a file is and which visit it belongs to. */
export function EditFileDialog({ file, onClose }: { file: AttachmentDto; onClose: () => void }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const id = useId();
  const update = useUpdateFile(file.id);
  const [kind, setKind] = useState(file.kind);
  const [visitId, setVisitId] = useState(file.visitId ?? '');
  const [familyMemberId, setFamilyMemberId] = useState(file.member.id);
  const { isShared } = useEveryone();
  // A file belongs to a visit or to an expense, so a new visit replaces the expense.
  const keepsExpense = Boolean(file.expenseId) && !visitId;
  const isLinked = Boolean(visitId) || keepsExpense;

  function save(event: FormEvent): void {
    event.preventDefault();
    // The dialog can be inside a form in the component tree.
    event.stopPropagation();
    if (update.isPending) return;
    update.mutate(
      {
        kind,
        visitId: visitId || null,
        expenseId: keepsExpense ? file.expenseId : null,
        // With a link, it is the family member of that record.
        ...(!isLinked && { familyMemberId }),
      },
      {
        onSuccess: () => {
          toast.success(t('files.saved'));
          onClose();
        },
      },
    );
  }

  return (
    <FormDialog title={t('files.edit')} description={file.fileName} onClose={onClose}>
      <form className="flex flex-col gap-6" onSubmit={save}>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-kind`}>{t('files.kind')}</Label>
          <NativeSelect
            id={`${id}-kind`}
            value={kind}
            onChange={(event) => setKind(event.target.value as AttachmentKind)}
          >
            {ATTACHMENT_KINDS.map((name) => (
              <option key={name} value={name}>
                {labels.attachmentKind(name)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${id}-visit`}>{t('expenses.visit')}</Label>
          <VisitCombobox
            id={`${id}-visit`}
            aria-invalid={false}
            aria-describedby={file.expenseId ? `${id}-note` : undefined}
            value={visitId}
            onValueChange={setVisitId}
          />
          {file.expenseId && (
            <p id={`${id}-note`} className="text-sm text-muted-foreground">
              {t('files.replacesExpense')}
            </p>
          )}
        </div>
        {isShared && !isLinked && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-member`}>{t('family.member')}</Label>
            <MemberSelect
              id={`${id}-member`}
              current={file.member}
              value={familyMemberId}
              onChange={(event) => setFamilyMemberId(event.target.value)}
            />
          </div>
        )}
        {update.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t('states.actionFailed')}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" aria-disabled={update.isPending}>
            {t('files.save')}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}
