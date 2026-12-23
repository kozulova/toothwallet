import { comparableName } from '@toothwallet/domain';
import { type ClinicDto, createClinicSchema } from '@toothwallet/shared';
import { useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Form, FormField, useUnsavedChanges } from '@/components/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { schemaResolver, showServerErrors, textOrNull } from '@/lib/forms';

import { useClinics, useSaveClinic } from './api';

interface ClinicFormProps {
  clinic?: ClinicDto;
  initialName?: string;
  /** Runs after saving. Navigation in it does not ask about unsaved changes. */
  onSaved: (clinic: ClinicDto) => void;
  onCancel: () => void;
}

interface Values {
  name: string;
  address: string;
  phone: string;
  notes: string;
}

export function ClinicForm({ clinic, initialName = '', onSaved, onCancel }: ClinicFormProps) {
  const form = useForm({
    mode: 'onTouched',
    defaultValues: {
      name: clinic?.name ?? initialName,
      address: clinic?.address ?? '',
      phone: clinic?.phone ?? '',
      notes: clinic?.notes ?? '',
    },
    resolver: schemaResolver({
      schema: createClinicSchema,
      toInput: ({ name, address, phone, notes }: Values) => ({
        name,
        address: textOrNull(address),
        phone: textOrNull(phone),
        notes: textOrNull(notes),
      }),
    }),
  });

  return (
    <FormProvider {...form}>
      <Fields clinic={clinic} form={form} onSaved={onSaved} onCancel={onCancel} />
    </FormProvider>
  );
}

function Fields({
  clinic,
  form,
  onSaved,
  onCancel,
}: Pick<ClinicFormProps, 'onSaved' | 'onCancel'> & {
  clinic: ClinicDto | undefined;
  form: ReturnType<typeof useForm<Values, unknown, Parameters<typeof createClinicSchema.parse>[0]>>;
}) {
  const { t } = useTranslation();
  const save = useSaveClinic(clinic?.id);
  const { leave, question } = useUnsavedChanges();
  const [hasFailed, setFailed] = useState(false);
  const { register, control } = form;
  const name = useWatch({ control, name: 'name' });
  const twin = useClinics().data?.find(
    (other) => other.id !== clinic?.id && comparableName(other.name) === comparableName(name),
  );

  const submit = form.handleSubmit(async (input) => {
    setFailed(false);
    try {
      const saved = await save.mutateAsync(createClinicSchema.parse(input));
      leave(() => onSaved(saved));
    } catch (error) {
      setFailed(!showServerErrors(form, error));
    }
  });

  return (
    <Form
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t('clinics.save')}
      hasFailed={hasFailed}
    >
      <FormField
        name="name"
        label={t('clinics.name')}
        help={twin && t('clinics.similar', { name: twin.name })}
      >
        {(props) => <Input {...props} {...register('name')} autoComplete="off" />}
      </FormField>
      <FormField name="address" label={t('clinics.address')} optional>
        {(props) => <Textarea {...props} {...register('address')} rows={2} />}
      </FormField>
      <FormField name="phone" label={t('clinics.phone')} optional>
        {(props) => <Input {...props} {...register('phone')} type="tel" autoComplete="off" />}
      </FormField>
      <FormField name="notes" label={t('fields.notes')} optional>
        {(props) => <Textarea {...props} {...register('notes')} rows={2} />}
      </FormField>
      {question}
    </Form>
  );
}
