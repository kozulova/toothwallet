import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { type ReactNode, type Ref, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ControlProps } from '@/components/form';
import { ErrorState } from '@/components/states';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface ComboboxOption {
  value: string;
  label: string;
  /** More text to search in. */
  keywords?: string[];
}

/** The request that loads the options, for example the result of `useQuery`. */
interface OptionsQuery {
  data: unknown;
  isError: boolean;
  refetch: () => unknown;
}

interface ComboboxProps extends Partial<ControlProps> {
  groups: { heading?: string; options: ComboboxOption[] }[];
  value: string;
  onValueChange: (value: string) => void;
  /** Leave out if the options do not have to be loaded. */
  query?: OptionsQuery;
  /** Shown for an empty value, and offered as a choice to clear it. */
  emptyLabel?: string;
  selectedLabel?: string;
  searchLabel: string;
  /** Offers to create what was typed, if nothing has exactly that name. */
  onCreate?: (text: string) => void;
  ref?: Ref<HTMLButtonElement>;
  onBlur?: () => void;
}

/** A searchable choice. */
export function Combobox({
  groups,
  query,
  value,
  onValueChange,
  emptyLabel,
  selectedLabel,
  searchLabel,
  onCreate,
  ref,
  onBlur,
  ...control
}: ComboboxProps) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const options = groups.flatMap((group) => group.options);
  const label = options.find((option) => option.value === value)?.label ?? selectedLabel;
  const text = search.trim();
  const isMissing = query !== undefined && query.data === undefined;
  // Without the options, nobody can tell whether something with this name exists already.
  const canCreate =
    !isMissing && onCreate && text && !options.some((option) => same(option.label, text));

  function close(): void {
    setOpen(false);
    setSearch('');
  }
  function choose(next: string): void {
    onValueChange(next);
    close();
  }
  const item = (key: string, itemValue: string, content: ReactNode, keywords?: string[]) => (
    <CommandItem
      key={key}
      value={key}
      {...(keywords && { keywords })}
      onSelect={() => choose(itemValue)}
      className="min-h-10"
    >
      <Check aria-hidden className={cn(itemValue !== value && 'invisible')} />
      {content}
    </CommandItem>
  );

  return (
    <Popover open={isOpen} onOpenChange={(open) => (open ? setOpen(true) : close())}>
      <PopoverTrigger asChild>
        <Button
          {...control}
          ref={ref}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={isOpen}
          onBlur={onBlur}
          className="w-full justify-between px-3 text-left text-base font-normal hover:bg-popover md:text-sm"
        >
          <span className={cn('truncate', !label && 'text-muted-foreground')}>
            {label ?? (value ? t('forms.unknownChoice') : emptyLabel) ?? t('forms.choose')}
          </span>
          <ChevronsUpDown aria-hidden className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <Command label={searchLabel}>
          <CommandInput value={search} onValueChange={setSearch} placeholder={searchLabel} />
          <CommandList>
            {!canCreate && !isMissing && <CommandEmpty>{t('forms.nothingFound')}</CommandEmpty>}
            {isMissing && !query.isError && (
              <p role="status" className="px-3 py-6 text-sm text-muted-foreground">
                {t('states.loading')}
              </p>
            )}
            {isMissing && query.isError && (
              <div className="px-3 text-sm">
                <ErrorState onRetry={() => void query.refetch()} />
              </div>
            )}
            {emptyLabel && !text && <CommandGroup>{item('empty', '', emptyLabel)}</CommandGroup>}
            {groups
              .filter((group) => group.options.length > 0)
              .map((group, index) => (
                <CommandGroup key={group.heading ?? index} heading={group.heading}>
                  {group.options.map((option) =>
                    item(`${index}:${option.value}`, option.value, option.label, [
                      option.label,
                      ...(option.keywords ?? []),
                    ]),
                  )}
                </CommandGroup>
              ))}
            {canCreate && (
              <CommandGroup forceMount>
                <CommandItem
                  forceMount
                  value="create"
                  className="min-h-10"
                  onSelect={() => {
                    close();
                    onCreate(text);
                  }}
                >
                  <Plus aria-hidden />
                  {t('forms.create', { name: text })}
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
