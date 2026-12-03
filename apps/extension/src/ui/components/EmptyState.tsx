import type { ReactNode } from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon === undefined ? null : (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-jp-bg text-jp-muted">
          {icon}
        </div>
      )}
      <p className="text-[13px] font-medium text-jp-text">{title}</p>
      <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-jp-muted">{description}</p>
      {action === undefined ? null : <div className="mt-4">{action}</div>}
    </div>
  );
}
