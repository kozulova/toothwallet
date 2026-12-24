import { TREATMENT_TYPES } from '@toothwallet/domain';
import {
  type FamilyDto,
  type UpdateVisitInput,
  updateVisitSchema,
  type VisitDetailDto,
} from '@toothwallet/shared';
import { Plus } from 'lucide-react';
import { type ReactNode, useEffect, useId, useState } from 'react';
import {
  Controller,
  FormProvider,
  useFieldArray,
  useForm,
  type UseFormReturn,
  useFormState,
  useWatch,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { Form, FormField, useUnsavedChanges } from '@/components/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ClinicCombobox } from '@/features/clinics/clinic-combobox';
import { FamilyState } from '@/features/family/family-state';
import { MemberField } from '@/features/family/member-select';
import { hasBabyTeeth } from '@/features/family/use-member-labels';
import { onlyMemberId, useEveryone } from '@/features/family/use-members';
import { FileList } from '@/features/files/file-list';
import { FileUploader } from '@/features/files/file-uploader';
import { useReportNotStored, useUploads } from '@/features/files/uploads';
import { ToothChart, ToothTags } from '@/features/teeth/tooth-chart';
import { useLabels } from '@/hooks/use-labels';
import { today } from '@/lib/format';
import { schemaResolver, showServerErrors, textOrNull } from '@/lib/forms';

import { useDentists, useSaveVisit } from './api';

interface TreatmentValues {
  treatmentId?: string | undefined;
  type: string;
  description: string;
  toothNumbers: number[];
}

interface Values {
  familyMemberId: string;
  visitDate: string;
  clinicId: string;
  dentist: { name: string; specialty: string };
  notes: string;
  treatments: TreatmentValues[];
}

const EMPTY_TREATMENT: TreatmentValues = { type: '', description: '', toothNumbers: [] };

/** The form always offers a treatment. One that was left untouched is not saved. */
const isUntouched = ({ treatmentId, type, description, toothNumbers }: TreatmentValues) =>
  !treatmentId && !type && !description.trim() && toothNumbers.length === 0;

/** Untouched treatments are not sent, so positions in the request can differ from the form. */
function toFormPath(path: string, { treatments }: Pick<Values, 'treatments'>): string {
  return path.replace(/^treatments\.(\d+)/, (_, position) => {
    const sent = treatments.flatMap((treatment, index) => (isUntouched(treatment) ? [] : [index]));
    return `treatments.${sent[Number(position)] ?? position}`;
  });
}

const resolver = schemaResolver<Values, UpdateVisitInput>({
  schema: updateVisitSchema.required({ familyMemberId: true, visitDate: true }),
  toInput: ({ familyMemberId, visitDate, clinicId, dentist, notes, treatments }) => ({
    familyMemberId: familyMemberId || undefined,
    visitDate: visitDate || undefined,
    clinicId: clinicId || null,
    dentist:
      dentist.name.trim() || dentist.specialty.trim()
        ? { name: dentist.name, specialty: textOrNull(dentist.specialty) }
        : null,
    notes: textOrNull(notes),
    treatments: treatments
      .filter((treatment) => !isUntouched(treatment))
      .map(({ treatmentId, type, description, toothNumbers }) => ({
        ...(treatmentId && { id: treatmentId }),
        type: type || undefined,
        description: textOrNull(description),
        toothNumbers,
      })),
  }),
  toFormPath,
  check: ({ visitDate }) =>
    visitDate > today() ? [{ path: 'visitDate', type: 'DATE_IN_FUTURE' }] : [],
});

interface VisitFormProps {
  visit?: VisitDetailDto;
  onSaved: (visit: VisitDetailDto) => void;
  onCancel: () => void;
}

export const VisitForm = (props: VisitFormProps) => (
  <FamilyState>{(family) => <LoadedForm {...props} family={family} />}</FamilyState>
);

function LoadedForm({ visit, family, onSaved, onCancel }: VisitFormProps & { family: FamilyDto }) {
  const form = useForm<Values, unknown, UpdateVisitInput>({
    mode: 'onTouched',
    defaultValues: {
      familyMemberId: visit?.member.id ?? onlyMemberId(family) ?? '',
      visitDate: visit?.visitDate ?? today(),
      clinicId: visit?.clinic?.id ?? '',
      dentist: { name: visit?.dentist?.name ?? '', specialty: visit?.dentist?.specialty ?? '' },
      notes: visit?.notes ?? '',
      treatments: visit?.treatments.length
        ? visit.treatments.map(({ id, type, description, toothNumbers }) => ({
            treatmentId: id,
            type,
            description: description ?? '',
            toothNumbers,
          }))
        : [EMPTY_TREATMENT],
    },
    resolver,
  });

  return (
    <FormProvider {...form}>
      <Fields form={form} visit={visit} onSaved={onSaved} onCancel={onCancel} />
    </FormProvider>
  );
}

type VisitFormState = UseFormReturn<Values, unknown, UpdateVisitInput>;

function Fields({
  form,
  visit,
  onSaved,
  onCancel,
}: Pick<VisitFormProps, 'onSaved' | 'onCancel'> & {
  form: VisitFormState;
  visit: VisitDetailDto | undefined;
}) {
  const { t } = useTranslation();
  const save = useSaveVisit(visit?.id);
  const dentists = useDentists().data ?? [];
  const dentistList = useId();
  const uploads = useUploads();
  const reportNotStored = useReportNotStored();
  const { leave, question } = useUnsavedChanges({ hasOther: uploads.hasFilesToSend });
  const [hasFailed, setFailed] = useState(false);
  const { register, control } = form;
  const [dentist, familyMemberId] = useWatch({ control, name: ['dentist', 'familyMemberId'] });
  const isMoving = visit !== undefined && familyMemberId !== visit.member.id;

  const submit = form.handleSubmit(async (input) => {
    setFailed(false);
    try {
      const saved = await save.mutateAsync(input);
      const link = { visitId: saved.id };
      // The visit is safe by now, whatever happens to the files.
      const notStored = await uploads.sendAll(link);
      leave(() => onSaved(saved));
      reportNotStored(notStored, link);
    } catch (error) {
      setFailed(!showServerErrors(form, error, (path) => toFormPath(path, form.getValues())));
    }
  });

  return (
    <Form
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t('visits.save')}
      hasFailed={hasFailed}
    >
      <Section title={t('visits.information')}>
        <MemberField
          current={visit?.member}
          help={
            isMoving &&
            visit.expenses.length + visit.attachments.length > 0 &&
            t('family.movesAlong')
          }
        />
        <div className="grid gap-6 md:grid-cols-2">
          <FormField name="visitDate" label={t('visits.date')}>
            {(props) => (
              <Input
                {...props}
                {...register('visitDate')}
                type="date"
                max={today()}
                min="1900-01-01"
              />
            )}
          </FormField>
          <FormField name="clinicId" label={t('expenses.clinic')} optional>
            {(props) => (
              <Controller
                control={control}
                name="clinicId"
                render={({ field: { onChange, value, ref, onBlur } }) => (
                  <ClinicCombobox
                    {...props}
                    ref={ref}
                    canCreate
                    linkedClinic={visit?.clinic}
                    value={value}
                    onBlur={onBlur}
                    onValueChange={onChange}
                  />
                )}
              />
            )}
          </FormField>
          <FormField name="dentist.name" label={t('visits.dentist')} optional>
            {(props) => (
              <Input
                {...props}
                {...register('dentist.name', {
                  onChange: (event: { target: { value: string } }) => {
                    const known = dentists.find(({ name }) => name === event.target.value);
                    if (known?.specialty && !form.getValues('dentist.specialty')) {
                      form.setValue('dentist.specialty', known.specialty);
                    }
                  },
                })}
                list={dentistList}
                autoComplete="off"
              />
            )}
          </FormField>
          <datalist id={dentistList}>
            {dentists.map(({ name }) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {(dentist.name || dentist.specialty) && (
            <FormField name="dentist.specialty" label={t('visits.specialty')} optional>
              {(props) => (
                <Input {...props} {...register('dentist.specialty')} autoComplete="off" />
              )}
            </FormField>
          )}
        </div>
        <FormField name="notes" label={t('fields.notes')} optional>
          {(props) => <Textarea {...props} {...register('notes')} rows={3} />}
        </FormField>
      </Section>

      <Section title={t('visits.treatments')}>
        <Treatments form={form} />
      </Section>

      <Section title={t('files.title')} optional>
        {visit && visit.attachments.length > 0 && (
          <FileList files={visit.attachments} within="visit" />
        )}
        {!visit?.member.isArchived && <FileUploader uploads={uploads} />}
      </Section>
      {question}
    </Form>
  );
}

function Section({
  title,
  optional = false,
  children,
}: {
  title: string;
  optional?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6">
      <h2 id={id} className="text-lg font-semibold">
        {title}
        {optional && (
          <span className="text-sm font-normal text-muted-foreground">
            {' '}
            ({t('forms.optional')})
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}

/** One treatment is open at a time, so only one tooth chart is on screen. */
function Treatments({ form }: { form: VisitFormState }) {
  const { t } = useTranslation();
  const { control, getValues } = form;
  const { fields, append, remove, insert } = useFieldArray({
    control,
    name: 'treatments',
    keyName: 'key',
  });
  const [open, setOpen] = useState(0);
  const { errors, submitCount } = useFormState({ control });

  // After saving with errors, open the treatment that needs attention.
  useEffect(() => {
    const list = form.formState.errors.treatments;
    const index = Array.isArray(list) ? list.findIndex(Boolean) : -1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to a submit, not to render
    if (submitCount > 0 && index >= 0) setOpen(index);
  }, [submitCount, form]);

  function removeTreatment(index: number): void {
    const removed = getValues(`treatments.${index}`);
    remove(index);
    setOpen(Math.max(0, index - 1));
    if (isUntouched(removed)) return;
    toast(t('visits.treatmentRemoved'), {
      action: {
        label: t('actions.undo'),
        onClick: () => {
          insert(index, removed);
          setOpen(index);
        },
      },
    });
  }

  return (
    <>
      <ul className="flex flex-col gap-4">
        {fields.map((field, index) => (
          <li key={field.key} className="rounded-lg bg-card p-4 lg:p-6">
            <Treatment
              form={form}
              index={index}
              isOpen={index === open}
              hasError={Boolean(errors.treatments?.[index])}
              onOpen={() => setOpen(index)}
              onRemove={() => removeTreatment(index)}
            />
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() => {
          append(EMPTY_TREATMENT, { focusName: `treatments.${fields.length}.type` });
          setOpen(fields.length);
        }}
      >
        <Plus aria-hidden />
        {t('visits.addTreatment')}
      </Button>
    </>
  );
}

function Treatment({
  form,
  index,
  isOpen,
  hasError,
  onOpen,
  onRemove,
}: {
  form: VisitFormState;
  index: number;
  isOpen: boolean;
  hasError: boolean;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { register, control } = form;
  const { type, toothNumbers } = useWatch({ control, name: `treatments.${index}` });
  const familyMemberId = useWatch({ control, name: 'familyMemberId' });
  const { everyone } = useEveryone();
  const knownType = TREATMENT_TYPES.find((name) => name === type);
  const title = t('visits.treatmentNumber', { number: index + 1 });
  const path = `treatments.${index}` as const;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0">
          {isOpen ? (
            <span className="font-semibold">{title}</span>
          ) : (
            <button
              type="button"
              aria-expanded={false}
              onClick={onOpen}
              className="flex min-h-10 flex-wrap items-center gap-x-3 text-left font-semibold"
            >
              <span className="sr-only">{title}: </span>
              {knownType ? labels.treatment(knownType) : title}
              <ToothTags teeth={toothNumbers} />
              {hasError && (
                <span className="text-sm font-normal text-destructive">
                  {t('visits.treatmentError')}
                </span>
              )}
            </button>
          )}
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-10"
          onClick={onRemove}
          aria-label={t('visits.removeTreatment', { number: index + 1 })}
        >
          {t('actions.remove')}
        </Button>
      </div>
      {isOpen && (
        <div className="mt-3 flex flex-col gap-6">
          <FormField name={`${path}.type`} label={t('visits.treatmentType')} className="max-w-sm">
            {(props) => (
              <NativeSelect {...props} {...register(`${path}.type`)}>
                <option value="">{t('forms.choose')}</option>
                {TREATMENT_TYPES.map((name) => (
                  <option key={name} value={name}>
                    {labels.treatment(name)}
                  </option>
                ))}
              </NativeSelect>
            )}
          </FormField>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">
              {t('visits.teeth')}{' '}
              <span className="font-normal text-muted-foreground">({t('forms.optional')})</span>
            </p>
            <Controller
              control={control}
              name={`${path}.toothNumbers`}
              render={({ field: { value, onChange } }) => (
                <ToothChart
                  mode="select"
                  label={t('visits.teethOf', { treatment: title })}
                  selected={value}
                  startsWithBabyTeeth={hasBabyTeeth(
                    everyone.find(({ id }) => id === familyMemberId),
                  )}
                  onSelectedChange={onChange}
                />
              )}
            />
          </div>
          <FormField
            name={`${path}.description`}
            label={t('fields.description')}
            optional={type !== 'other'}
          >
            {(props) => (
              <Input {...props} {...register(`${path}.description`)} autoComplete="off" />
            )}
          </FormField>
        </div>
      )}
    </>
  );
}
