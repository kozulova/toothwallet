import { RELATIONSHIPS } from '@toothwallet/domain';
import {
  createFamilyMemberSchema,
  type FamilyMemberDto,
  type UpdateFamilyMemberInput,
  updateFamilyMemberSchema,
} from '@toothwallet/shared';
import { useState } from 'react';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { ZodType } from 'zod';

import { Form, FormField, useUnsavedChanges } from '@/components/form';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { today } from '@/lib/format';
import { schemaResolver, showServerErrors, textOrNull } from '@/lib/forms';

import { useSaveMember } from './api';

const CHOICES = RELATIONSHIPS.filter((relationship) => relationship !== 'self');

interface MemberFormProps {
  member?: FamilyMemberDto;
  /** Runs after saving. Navigation in it does not ask about unsaved changes. */
  onSaved: (member: FamilyMemberDto) => void;
  onCancel: () => void;
}

interface Values {
  firstName: string;
  lastName: string;
  relationship: string;
  dateOfBirth: string;
}

export function MemberForm({ member, onSaved, onCancel }: MemberFormProps) {
  const isOwner = member?.relationship === 'self';
  const schema: ZodType<UpdateFamilyMemberInput> = isOwner
    ? updateFamilyMemberSchema
    : createFamilyMemberSchema;
  const form = useForm({
    mode: 'onTouched',
    defaultValues: {
      firstName: member?.firstName ?? '',
      lastName: member?.lastName ?? '',
      relationship: member?.relationship ?? '',
      dateOfBirth: member?.dateOfBirth ?? '',
    },
    resolver: schemaResolver({
      schema,
      toInput: ({ firstName, lastName, relationship, dateOfBirth }: Values) => ({
        firstName,
        lastName: textOrNull(lastName),
        dateOfBirth: dateOfBirth || null,
        // The API refuses this field for the owner, even unchanged.
        ...(!isOwner && { relationship: relationship || undefined }),
      }),
      check: ({ dateOfBirth }) =>
        dateOfBirth > today() ? [{ path: 'dateOfBirth', type: 'DATE_IN_FUTURE' }] : [],
    }),
  });

  return (
    <FormProvider {...form}>
      <Fields member={member} form={form} onSaved={onSaved} onCancel={onCancel} />
    </FormProvider>
  );
}

function Fields({
  member,
  form,
  onSaved,
  onCancel,
}: Pick<MemberFormProps, 'onSaved' | 'onCancel'> & {
  member: FamilyMemberDto | undefined;
  form: UseFormReturn<Values, unknown, UpdateFamilyMemberInput>;
}) {
  const { t } = useTranslation();
  const save = useSaveMember(member?.id);
  const { leave, question } = useUnsavedChanges();
  const [hasFailed, setFailed] = useState(false);
  const { register } = form;

  const submit = form.handleSubmit(async (input) => {
    setFailed(false);
    try {
      const saved = await save.mutateAsync(input);
      leave(() => onSaved(saved));
    } catch (error) {
      setFailed(!showServerErrors(form, error));
    }
  });

  return (
    <Form
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t('family.save')}
      hasFailed={hasFailed}
    >
      <FormField name="firstName" label={t('family.firstName')}>
        {(props) => <Input {...props} {...register('firstName')} autoComplete="off" />}
      </FormField>
      <FormField name="lastName" label={t('family.lastName')} optional>
        {(props) => <Input {...props} {...register('lastName')} autoComplete="off" />}
      </FormField>
      {member?.relationship !== 'self' && (
        <FormField name="relationship" label={t('family.relationship')}>
          {(props) => (
            <NativeSelect {...props} {...register('relationship')}>
              <option value="" disabled>
                {t('forms.choose')}
              </option>
              {CHOICES.map((relationship) => (
                <option key={relationship} value={relationship}>
                  {t(`family.relationships.${relationship}`)}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      )}
      <FormField name="dateOfBirth" label={t('family.dateOfBirth')} optional>
        {(props) => (
          <Input
            {...props}
            {...register('dateOfBirth')}
            type="date"
            max={today()}
            min="1900-01-01"
          />
        )}
      </FormField>
      {question}
    </Form>
  );
}
