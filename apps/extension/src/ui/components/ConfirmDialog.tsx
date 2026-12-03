import { useEffect, useState } from 'react';
import { messages } from '@/i18n/zh-CN';
import { Button } from './Button';
import { Input } from './Input';
import { Modal } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  requireText?: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  requireText,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (open) {
      setTyped('');
    }
  }, [open]);

  const blocked = requireText !== undefined && typed !== requireText;

  return (
    <Modal
      open={open}
      title={title}
      description={description}
      danger
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="danger" size="sm" disabled={blocked} loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {requireText === undefined ? null : (
        <Input
          label={`请输入 ${requireText} 以确认`}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={requireText}
          autoComplete="off"
          spellCheck={false}
        />
      )}
      <p className="text-[11px] text-jp-muted">{messages.app.localOnly}</p>
    </Modal>
  );
}
