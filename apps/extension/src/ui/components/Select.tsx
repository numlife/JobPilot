import { useId } from 'react';
import { cn } from '@/ui/lib/cn';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  hint?: string | undefined;
  disabled?: boolean;
}

export function Select({ label, value, options, onChange, hint, disabled }: SelectProps) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[12px] font-medium text-jp-text">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'h-9 w-full rounded-jp-control border border-jp-border bg-white px-2.5 text-[13px] text-jp-text outline-none transition focus:border-jp-primary focus:ring-2 focus:ring-jp-primary/15 disabled:opacity-50',
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint === undefined ? null : (
        <p className="text-[11px] leading-relaxed text-jp-muted">{hint}</p>
      )}
    </div>
  );
}
