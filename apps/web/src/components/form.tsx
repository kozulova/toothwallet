import { CircleAlert } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { get, useFormContext, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface ControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

interface FormFieldProps {
  /** Path in the form values. Errors are looked up here. */
  name: string;
  label: string;
  optional?: boolean;
  help?: ReactNode;
  /** Values for the error text, such as the number of decimals. */
  errorValues?: Record<string, unknown>;
  className?: string;
  children: (props: ControlProps) => ReactNode;
}

/** Label, control, help and error, connected for assistive technology. */
export function FormField({
  name,
  label,
  optional = false,
  help,
  errorValues,
  className,
  children,
}: FormFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const message = useErrorMessage(name, errorValues);
  const hasNote = Boolean(message ?? help);

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {optional && (
          <span className="font-normal text-muted-foreground">({t('forms.optional')})</span>
        )}
      </Label>
      {children({
        id,
        'aria-invalid': message !== undefined,
        'aria-describedby': hasNote ? `${id}-note` : undefined,
      })}
      {hasNote && (
        <div
          id={`${id}-note`}
          className={cn('text-sm', message ? 'text-destructive' : 'text-muted-foreground')}
        >
          {message ? (
            <span className="flex gap-1.5">
              <CircleAlert aria-hidden size={16} className="mt-0.5 shrink-0" />
              {message}
            </span>
          ) : (
            help
          )}
        </div>
      )}
    </div>
  );
}

/** The text for a field's error code. A missing value is not mentioned until the user saves. */
function useErrorMessage(name: string, values: Record<string, unknown> = {}): string | undefined {
  const { t } = useTranslation();
  const { errors, isSubmitted } = useFormState();
  const error: { type?: string } | undefined = get(errors, name);
  const code = error?.type;
  if (!code || (code === 'REQUIRED' && !isSubmitted)) return undefined;
  return errorText(t, name, code, values);
}

type Translate = ReturnType<typeof useTranslation>['t'];

function errorText(t: Translate, name: string, code: string, values: Record<string, unknown>) {
  const field = name.split('.').at(-1) ?? name;
  // Codes come from the API, so the keys are only known at run time.
  const translate = t as unknown as (keys: string[], values: Record<string, unknown>) => string;
  return translate([`errors.${field}.${code}`, `errors.${code}`, 'errors.INVALID_VALUE'], values);
}

interface FormProps {
  onSubmit: (event: FormEvent) => Promise<void>;
  submitLabel: string;
  onCancel: () => void;
  /** Set when saving failed for a reason that belongs to no field. */
  hasFailed: boolean;
  children: ReactNode;
}

/** The frame of every form: fields, what went wrong, and buttons that stay in view on mobile. */
export function Form({ onSubmit, submitLabel, onCancel, hasFailed, children }: FormProps) {
  const { t } = useTranslation();
  const { isSubmitting } = useFormState();

  return (
    <form
      noValidate
      className="flex shrink-0 grow flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        // A form in a dialog can be inside another form in the component tree.
        event.stopPropagation();
        if (!isSubmitting) void onSubmit(event);
      }}
    >
      {children}
      <ErrorSummary />
      {hasFailed && (
        <p role="alert" className="flex gap-2 rounded-md bg-destructive-soft px-4 py-3 text-sm">
          <CircleAlert aria-hidden size={20} className="shrink-0 text-destructive" />
          {t('forms.saveFailed')}
        </p>
      )}
      <div className="sticky bottom-0 -mx-4 mt-auto flex justify-end gap-2 border-t border-border bg-background px-4 py-3 md:static md:mx-0 md:border-0 md:p-0">
        <Button type="button" variant="outline" onClick={onCancel} className="grow md:grow-0">
          {t('actions.cancel')}
        </Button>
        <Button
          type="submit"
          aria-disabled={isSubmitting}
          className="grow md:grow-0"
          // Leaving a field can show an error, which moves this button away from under the click.
          onMouseDown={(event) => event.preventDefault()}
        >
          {isSubmitting ? t('forms.saving') : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** With two or more errors, says how many there are. Focus is already at the first one. */
function ErrorSummary() {
  const { t } = useTranslation();
  const { errors, isSubmitted } = useFormState();
  const count = countErrors(errors);
  if (!isSubmitted || count < 2) return null;

  return (
    <p role="alert" className="text-sm text-destructive">
      {t('forms.errorCount', { count })}
    </p>
  );
}

function countErrors(errors: unknown): number {
  if (typeof errors !== 'object' || errors === null) return 0;
  if (typeof (errors as { type?: unknown }).type === 'string') return 1;
  return Object.values(errors).reduce<number>((sum, error) => sum + countErrors(error), 0);
}

/**
 * Asks before unsaved changes are lost by leaving the page. `leave` runs a navigation after
 * saving, which needs no question. `hasOther` stands for changes outside the form values.
 */
export function useUnsavedChanges({ hasOther = false }: { hasOther?: boolean } = {}) {
  const { t } = useTranslation();
  const isDirty = useFormContext().formState.isDirty || hasOther;
  const isLeaving = useRef(false);
  const [isSaved, setSaved] = useState(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !isLeaving.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!isDirty || isSaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty, isSaved]);

  return {
    leave: (navigate: () => void) => {
      isLeaving.current = true;
      setSaved(true);
      navigate();
    },
    question: blocker.state === 'blocked' && (
      <ConfirmDialog
        title={t('forms.discardTitle')}
        description={t('forms.discardDescription')}
        confirmLabel={t('forms.discard')}
        cancelLabel={t('forms.keepEditing')}
        onConfirm={() => blocker.proceed()}
        onClose={() => blocker.reset()}
      />
    ),
  };
}
