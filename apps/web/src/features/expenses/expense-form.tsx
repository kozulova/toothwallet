import { EXPENSE_CATEGORIES } from '@toothwallet/domain';
import {
  type CreateExpenseInput,
  createExpenseSchema,
  type ExpenseDto,
  type FamilyDto,
  type VisitDto,
} from '@toothwallet/shared';
import { useId, useState } from 'react';
import { Controller, FormProvider, useForm, type UseFormReturn, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { Form, FormField, useUnsavedChanges } from '@/components/form';
import { MoneyText } from '@/components/money';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { ClinicCombobox } from '@/features/clinics/clinic-combobox';
import { FamilyState } from '@/features/family/family-state';
import { MemberField } from '@/features/family/member-select';
import { onlyMemberId, useMemberName } from '@/features/family/use-members';
import { useFiles } from '@/features/files/api';
import { FileList } from '@/features/files/file-list';
import { FileUploader } from '@/features/files/file-uploader';
import { useReportNotStored, useUploads } from '@/features/files/uploads';
import { useVisitChoices } from '@/features/visits/api';
import { VisitCombobox } from '@/features/visits/visit-combobox';
import { useLabels } from '@/hooks/use-labels';
import { amountProblem, decimalPlaces, readAmount, toDecimalText } from '@/lib/amount-input';
import { today } from '@/lib/format';
import { schemaResolver, showServerErrors, textOrNull } from '@/lib/forms';
import { useSettings } from '@/lib/settings';

import { useSaveExpense } from './api';
import { CurrencyCombobox } from './currency-combobox';

interface ExpenseFormProps {
  expense?: ExpenseDto;
  /** Links a new expense to this visit and copies its date. */
  visit?: Pick<VisitDto, 'id' | 'member' | 'visitDate' | 'clinic'>;
  onSaved: (expense: ExpenseDto) => void;
  onCancel: () => void;
}

interface Values {
  familyMemberId: string;
  amount: string;
  currency: string;
  paymentDate: string;
  category: string;
  description: string;
  visitId: string;
  clinicId: string;
}

const resolver = schemaResolver<Values, CreateExpenseInput>({
  schema: createExpenseSchema,
  toInput: (values) => ({
    // An expense of a visit always belongs to the person who was treated.
    ...(!values.visitId && { familyMemberId: values.familyMemberId || undefined }),
    paymentDate: values.paymentDate || undefined,
    amount: values.amount.trim() ? toDecimalText(values.amount) : undefined,
    currency: values.currency,
    category: values.category || undefined,
    description: textOrNull(values.description),
    visitId: values.visitId || null,
    clinicId: values.visitId ? null : values.clinicId || null,
  }),
  check: ({ paymentDate, amount, currency }) => [
    ...(paymentDate > today() ? [{ path: 'paymentDate', type: 'DATE_IN_FUTURE' }] : []),
    // A more helpful explanation than the general one of the schema
    ...(amount.trim() && readAmount(amount, currency) === undefined
      ? [{ path: 'amount', type: amountProblem(amount, currency) }]
      : []),
  ],
});

export const ExpenseForm = (props: ExpenseFormProps) => (
  <FamilyState>{(family) => <LoadedForm {...props} family={family} />}</FamilyState>
);

function LoadedForm({
  expense,
  visit,
  family,
  onSaved,
  onCancel,
}: ExpenseFormProps & { family: FamilyDto }) {
  const { currency } = useSettings();
  const linkedVisit = expense?.visit ?? visit;
  const member = (expense ?? visit)?.member;
  const form = useForm<Values, unknown, CreateExpenseInput>({
    mode: 'onTouched',
    defaultValues: {
      familyMemberId: (expense ?? visit)?.member.id ?? onlyMemberId(family) ?? '',
      amount: expense?.amount ?? '',
      currency: expense?.currency ?? currency,
      paymentDate: expense?.paymentDate ?? visit?.visitDate ?? today(),
      category: expense?.category ?? '',
      description: expense?.description ?? '',
      visitId: linkedVisit?.id ?? '',
      clinicId: expense && !expense.visit ? (expense.clinic?.id ?? '') : '',
    },
    resolver,
  });

  return (
    <FormProvider {...form}>
      <Fields
        form={form}
        id={expense?.id}
        member={expense?.member}
        linkedClinic={expense?.clinic}
        linkedVisit={
          linkedVisit &&
          member && { ...linkedVisit, member, clinic: expense?.clinic ?? visit?.clinic ?? null }
        }
        onSaved={onSaved}
        onCancel={onCancel}
      />
    </FormProvider>
  );
}

function Fields({
  form,
  id,
  member,
  linkedClinic,
  linkedVisit,
  onSaved,
  onCancel,
}: Pick<ExpenseFormProps, 'onSaved' | 'onCancel'> & {
  form: UseFormReturn<Values, unknown, CreateExpenseInput>;
  id: string | undefined;
  member: ExpenseDto['member'] | undefined;
  linkedClinic: ExpenseDto['clinic'] | undefined;
  linkedVisit: Pick<VisitDto, 'id' | 'member' | 'visitDate' | 'clinic'> | undefined;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const receiptId = useId();
  const save = useSaveExpense(id);
  const uploads = useUploads('receipt');
  const reportNotStored = useReportNotStored();
  const { leave, question } = useUnsavedChanges({ hasOther: uploads.hasFilesToSend });
  const [hasFailed, setFailed] = useState(false);
  const nameOfMember = useMemberName();
  const { register, control } = form;
  const [amount, currency, visitId] = useWatch({
    control,
    name: ['amount', 'currency', 'visitId'],
  });
  const readable = readAmount(amount, currency);
  const visits = useVisitChoices();
  const chosenVisit =
    visits.data?.find((visit) => visit.id === visitId) ??
    (linkedVisit?.id === visitId ? linkedVisit : undefined);

  const visitMember = chosenVisit && nameOfMember(chosenVisit.member);

  const submit = form.handleSubmit(async (input) => {
    setFailed(false);
    try {
      const saved = await save.mutateAsync(input);
      const link = { expenseId: saved.id };
      // The expense is safe by now, whatever happens to the files.
      const notStored = await uploads.sendAll(link);
      leave(() => onSaved(saved));
      reportNotStored(notStored, link);
    } catch (error) {
      setFailed(!showServerErrors(form, error));
    }
  });

  return (
    <Form
      onSubmit={submit}
      onCancel={onCancel}
      submitLabel={t('expenses.save')}
      hasFailed={hasFailed}
    >
      <div className="grid gap-6 md:grid-cols-2">
        <FormField
          name="amount"
          label={t('expenses.amount')}
          help={readable && <MoneyText amount={readable} currency={currency} />}
          errorValues={{ currency, count: decimalPlaces(currency) }}
        >
          {(props) => (
            <Input
              {...props}
              {...register('amount')}
              inputMode="decimal"
              autoComplete="off"
              className="text-lg font-semibold tabular-nums md:text-lg"
            />
          )}
        </FormField>
        <FormField name="currency" label={t('expenses.currency')}>
          {(props) => (
            <Controller
              control={control}
              name="currency"
              render={({ field: { onChange, value, ref, onBlur } }) => (
                <CurrencyCombobox
                  {...props}
                  ref={ref}
                  value={value}
                  onBlur={onBlur}
                  onValueChange={(next) => {
                    onChange(next);
                    // The number of decimals depends on the currency.
                    if (amount) void form.trigger('amount');
                  }}
                />
              )}
            />
          )}
        </FormField>
        <FormField name="paymentDate" label={t('expenses.paymentDate')}>
          {(props) => (
            <Input
              {...props}
              {...register('paymentDate')}
              type="date"
              max={today()}
              min="1900-01-01"
            />
          )}
        </FormField>
        <FormField name="category" label={t('expenses.category')}>
          {(props) => (
            <NativeSelect {...props} {...register('category')}>
              <option value="" disabled>
                {t('forms.choose')}
              </option>
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {labels.category(category)}
                </option>
              ))}
            </NativeSelect>
          )}
        </FormField>
      </div>
      <FormField name="description" label={t('fields.description')} optional>
        {(props) => <Input {...props} {...register('description')} autoComplete="off" />}
      </FormField>
      <FormField name="visitId" label={t('expenses.visit')} optional>
        {(props) => (
          <Controller
            control={control}
            name="visitId"
            render={({ field: { onChange, value, ref, onBlur } }) => (
              <VisitCombobox
                {...props}
                ref={ref}
                value={value}
                onBlur={onBlur}
                onValueChange={onChange}
                {...(linkedVisit && { linkedVisit })}
              />
            )}
          />
        )}
      </FormField>
      {!visitId && <MemberField current={member} />}
      {visitMember && (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">{t('family.member')}</span>
          <span className="text-muted-foreground">
            {t('family.memberOfVisit', { name: visitMember })}
          </span>
        </div>
      )}
      {visitId ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">{t('expenses.clinic')}</span>
          <span className="text-muted-foreground">
            {chosenVisit?.clinic
              ? t('expenses.clinicOfVisit', { name: chosenVisit.clinic.name })
              : t('expenses.noClinicOnVisit')}
          </span>
        </div>
      ) : (
        <FormField name="clinicId" label={t('expenses.clinic')} optional>
          {(props) => (
            <Controller
              control={control}
              name="clinicId"
              render={({ field: { onChange, value, ref, onBlur } }) => (
                <ClinicCombobox
                  {...props}
                  linkedClinic={linkedClinic}
                  ref={ref}
                  value={value}
                  onBlur={onBlur}
                  onValueChange={onChange}
                />
              )}
            />
          )}
        </FormField>
      )}
      <section aria-labelledby={receiptId} className="flex flex-col gap-3">
        <h3 id={receiptId} className="text-sm font-medium">
          {t('files.receipt')}{' '}
          <span className="font-normal text-muted-foreground">({t('forms.optional')})</span>
        </h3>
        {id && <StoredFiles expenseId={id} />}
        {!member?.isArchived && <FileUploader uploads={uploads} />}
      </section>
      {question}
    </Form>
  );
}

function StoredFiles({ expenseId }: { expenseId: string }) {
  const { items } = useFiles({ expenseId });
  return items.length > 0 && <FileList files={items} within="expense" />;
}
