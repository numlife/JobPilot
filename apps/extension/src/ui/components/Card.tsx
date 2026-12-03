import type { ReactNode } from 'react';
import { cn } from '@/ui/lib/cn';

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        'rounded-jp-card border border-jp-border bg-jp-surface shadow-jp-card',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-jp-border px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-[13px] font-medium text-jp-text">{title}</h2>
        {description === undefined ? null : (
          <p className="mt-1 text-[11px] leading-relaxed text-jp-muted">{description}</p>
        )}
      </div>
      {action === undefined ? null : <div className="shrink-0">{action}</div>}
    </div>
  );
}
