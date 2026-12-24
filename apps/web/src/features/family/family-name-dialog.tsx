import { type FamilyDto, updateFamilySchema } from '@toothwallet/shared';
import { useState } from 'react';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { Form, FormField, useUnsavedChanges } from '@/components/form';
import { FormDialog, useCloseRoute } from '@/components/route-dialog';
import { Input } from '@/components/ui/input';
import { RecordState } from '@/features/system/record-state';
import { schemaResolver, showServerErrors } from '@/lib/forms';

import { useFamily, useRenameFamily } from './api';

interface Values {
  name: string;
}

export function Component() {
  const { t } = useTranslation();
  const family = useFamily();
  const close = useCloseRoute('/family');

  return (
    <FormDialog title={t('family.rename')} onClose={close}>
      <RecordState query={family} missing={t('states.loadFailed')}>
        {(data) => <NameForm family={data} onClose={close} />}
      </RecordState>
    </FormDialog>
  );
}

function NameForm({ family, onClose }: { family: FamilyDto; onClose: () => void }) {
  const form = useForm({
    mode: 'onTouched',
    defaultValues: { name: family.name },
    resolver: schemaResolver({ schema: updateFamilySchema, toInput: (values: Values) => values }),
  });

  return (
    <FormProvider {...form}>
      <Fields form={form} onClose={onClose} />
    </FormProvider>
  );
}

function Fields({
  form,
  onClose,
}: {
  form: UseFormReturn<Values, unknown, Values>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const rename = useRenameFamily();
  const { leave, question } = useUnsavedChanges();
  const [hasFailed, setFailed] = useState(false);

  const submit = form.handleSubmit(async (input) => {
    setFailed(false);
    try {
      await rename.mutateAsync(input);
      toast.success(t('family.renamed'));
      leave(onClose);
    } catch (error) {
      setFailed(!showServerErrors(form, error));
    }
  });

  return (
    <Form
      onSubmit={submit}
      onCancel={onClose}
      submitLabel={t('family.saveName')}
      hasFailed={hasFailed}
    >
      <FormField name="name" label={t('family.name')}>
        {(props) => <Input {...props} {...form.register('name')} autoComplete="off" />}
      </FormField>
      {question}
    </Form>
  );
}
