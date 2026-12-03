import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/ui/lib/cn';
import { IconLock } from './icons';

export interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  danger?: boolean;
}

export function Modal({ open, title, description, children, footer, onClose, danger }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || panelRef.current === null) {
        return;
      }
      const nodes = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]',
      );
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (first === undefined || last === undefined) {
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    const focusable = panelRef.current?.querySelector<HTMLElement>(
      'input, textarea, select, button',
    );
    focusable?.focus();

    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
      onMouseDown={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-jp-card border border-jp-border bg-white shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-jp-border px-5 py-4">
          {danger === true ? (
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-50 text-jp-danger">
              <IconLock width={14} height={14} />
            </span>
          ) : null}
          <div className="min-w-0">
            <h2
              className={cn(
                'text-[14px] font-medium',
                danger === true ? 'text-jp-danger' : 'text-jp-text',
              )}
            >
              {title}
            </h2>
            {description === undefined ? null : (
              <p className="mt-1 text-[11px] leading-relaxed text-jp-muted">{description}</p>
            )}
          </div>
        </div>

        {children === undefined ? null : <div className="space-y-4 px-5 py-4">{children}</div>}
        {footer === undefined ? null : (
          <div className="flex items-center justify-end gap-2 border-t border-jp-border px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
