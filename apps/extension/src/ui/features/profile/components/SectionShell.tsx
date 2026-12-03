import type { ReactNode } from 'react';
import { messages } from '@/i18n/zh-CN';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface SectionShellProps {
  title: string;
  description: string;
  state: SaveState;
  error: string | null;
  onSave: () => void;
  action?: ReactNode;
  children: ReactNode;
}

export function SectionShell({
  title,
  description,
  state,
  error,
  onSave,
  action,
  children,
}: SectionShellProps) {
  return (
    <Card>
      <CardHeader
        title={title}
        description={description}
        action={
          <div className="flex items-center gap-2">
            {state === 'saved' ? (
              <span className="text-[11px] text-jp-success">{messages.profile.saved}</span>
            ) : null}
            {state === 'error' ? (
              <span className="max-w-[220px] truncate text-[11px] text-jp-danger" role="alert">
                {error ?? messages.profile.saveFailed}
              </span>
            ) : null}
            {action}
            <Button size="sm" onClick={onSave} loading={state === 'saving'}>
              {state === 'saving' ? messages.profile.saving : messages.profile.saveSection}
            </Button>
          </div>
        }
      />
      <div className="space-y-4 px-5 py-4">{children}</div>
    </Card>
  );
}

export function ListCard({
  index,
  title,
  onRemove,
  children,
}: {
  index: number;
  title: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-jp-control border border-jp-border bg-jp-bg/50 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="truncate text-[12px] font-medium text-jp-text">
          {title.trim() === '' ? `#${index + 1}` : title}
        </p>
        <Button variant="ghost" size="sm" onClick={onRemove}>
          {messages.profile.removeItem}
        </Button>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}
