import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import type { SecurityStatusResult } from '@/infra/messaging/protocol';
import { Button } from '@/ui/components/Button';
import { Card } from '@/ui/components/Card';
import { Input } from '@/ui/components/Input';
import { Logo } from '@/ui/components/Logo';

export interface SecurityApi {
  lock: () => Promise<void>;
  onLocked: () => void;
  refresh: () => Promise<void>;
}

type Mode = 'loading' | 'setup' | 'unlock' | 'ready';

export function SecurityGate({ children }: { children: (api: SecurityApi) => ReactNode }) {
  const [mode, setMode] = useState<Mode>('loading');
  const [passphrase, setPassphrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyStatus = useCallback((status: SecurityStatusResult) => {
    if (!status.initialized) {
      setMode('setup');
    } else if (!status.unlocked) {
      setMode('unlock');
    } else {
      setMode('ready');
    }
  }, []);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const status = await sendMessage<SecurityStatusResult>('security.status', {});
      applyStatus(status);
    } catch (caught) {
      setMode('unlock');
      setError(caught instanceof AppError ? caught.message : '无法读取资料库状态');
    }
  }, [applyStatus]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onLocked = useCallback(() => {
    setMode('unlock');
    setPassphrase('');
    setConfirmation('');
    setError(messages.security.lockedHint);
  }, []);

  const lock = useCallback(async () => {
    const status = await sendMessage<SecurityStatusResult>('security.lock', {});
    applyStatus(status);
  }, [applyStatus]);

  async function submitSetup() {
    setError(null);
    if (passphrase.length < 8) {
      setError(messages.security.passphraseHint);
      return;
    }
    if (passphrase !== confirmation) {
      setError(messages.security.mismatch);
      return;
    }

    setBusy(true);
    try {
      const status = await sendMessage<SecurityStatusResult>('security.initialize', {
        passphrase,
      });
      setPassphrase('');
      setConfirmation('');
      applyStatus(status);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.security.unlockFailed);
    } finally {
      setBusy(false);
    }
  }

  async function submitUnlock() {
    setError(null);
    setBusy(true);
    try {
      const status = await sendMessage<SecurityStatusResult>('security.unlock', { passphrase });
      setPassphrase('');
      applyStatus(status);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.security.unlockFailed);
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'ready') {
    return <>{children({ lock, onLocked, refresh })}</>;
  }

  if (mode === 'loading') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-[12px] text-jp-muted">
        {messages.common.loading}
      </div>
    );
  }

  const isSetup = mode === 'setup';

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <Card className="w-full max-w-[440px] p-7">
        <div className="flex items-center gap-2.5">
          <Logo size={34} />
          <div>
            <p className="text-[15px] font-medium text-jp-text">{messages.app.name}</p>
            <p className="text-[10px] text-jp-muted">{messages.security.autoLockHint}</p>
          </div>
        </div>

        <h1 className="mt-6 text-[18px] font-medium text-jp-text">
          {isSetup ? messages.security.setupTitle : messages.security.unlockTitle}
        </h1>
        <p className="mt-1.5 text-[11px] leading-relaxed text-jp-muted">
          {isSetup ? messages.security.setupDescription : messages.security.unlockDescription}
        </p>

        <form
          className="mt-5 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void (isSetup ? submitSetup() : submitUnlock());
          }}
        >
          <Input
            label={messages.security.passphrase}
            type="password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
            autoComplete={isSetup ? 'new-password' : 'current-password'}
            autoFocus
            hint={isSetup ? messages.security.passphraseHint : undefined}
          />
          {isSetup ? (
            <Input
              label={messages.security.confirmPassphrase}
              type="password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="new-password"
            />
          ) : null}

          {error !== null ? (
            <p
              className="rounded-jp-control bg-red-50 px-3 py-2 text-[11px] text-jp-danger"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <Button type="submit" className="w-full" loading={busy}>
            {isSetup ? messages.security.initialize : messages.security.unlock}
          </Button>
        </form>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-jp-muted">
          {messages.profile.localOnly}
        </p>
      </Card>
    </div>
  );
}
