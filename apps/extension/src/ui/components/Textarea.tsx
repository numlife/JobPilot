import { useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/ui/lib/cn';

export interface TextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: string;
  hint?: string | undefined;
  error?: string | null;
}

export function Textarea({ label, hint, error, className, rows = 3, ...rest }: TextareaProps) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[12px] font-medium text-jp-text">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        className={cn(
          'w-full resize-y rounded-jp-control border bg-white px-3 py-2 text-[13px] leading-relaxed text-jp-text outline-none transition placeholder:text-slate-400 focus:ring-2',
          error === null || error === undefined
            ? 'border-jp-border focus:border-jp-primary focus:ring-jp-primary/15'
            : 'border-jp-danger focus:border-jp-danger focus:ring-jp-danger/15',
          className,
        )}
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
