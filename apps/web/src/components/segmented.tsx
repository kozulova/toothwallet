import { cn } from '@/lib/utils';

/** Buttons for switching between a few views of the same thing. */
export function Segmented<Value extends string>({
  label,
  options,
  value,
  onValueChange,
}: {
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onValueChange: (value: Value) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-md bg-accent p-1"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onValueChange(option.value)}
          className={cn(
            'min-h-9 min-w-14 rounded-sm px-3 text-sm',
            option.value === value && 'bg-background font-semibold',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
