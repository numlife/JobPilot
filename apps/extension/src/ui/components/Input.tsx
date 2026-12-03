import { useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  hint?: string | undefined;
  error?: string | null;
}

export function Input({ label, hint, error, className, ...rest }: InputProps) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[12px] font-medium text-jp-text">
        {label}
      </label>
      <input
        id={id}
        className={cn(
          'h-9 w-full rounded-jp-control border bg-white px-3 text-[13px] text-jp-text outline-none transition placeholder:text-slate-400 focus:ring-2',
          error === null || error === undefined
            ? 'border-jp-border focus:border-jp-primary focus:ring-jp-primary/15'
            : 'border-jp-danger focus:border-jp-danger focus:ring-jp-danger/15',
          className,
        )}
        aria-invalid={error !== null && error !== undefined}
        {...rest}
      />
      {error !== null && error !== undefined ? (
        <p className="text-[11px] text-jp-danger" role="alert">
          {error}
        </p>
      ) : hint === undefined ? null : (
        <p className="text-[11px] leading-relaxed text-jp-muted">{hint}</p>
      )}
    </div>
  );
}
