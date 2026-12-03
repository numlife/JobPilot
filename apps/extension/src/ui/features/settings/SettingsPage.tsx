import { useEffect, useState } from 'react';
import {
  AppSettingsSchema,
  DEFAULT_SETTINGS,
  type AppSettings,
  type RetentionDays,
} from '@/core/settings/schema';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import type { AiHealthResult, SecurityStatusResult } from '@/infra/messaging/protocol';
import { Badge } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { Input } from '@/ui/components/Input';
import { PageHeader } from '@/ui/components/PageHeader';
import { Select } from '@/ui/components/Select';
import { Toggle } from '@/ui/components/Toggle';
import { IconCheck, IconRefresh } from '@/ui/components/icons';
import { useSettingsStore } from '@/ui/stores/settings-store';

const RETENTION_VALUES: Record<string, RetentionDays> = {
  '30': 30,
  '90': 90,
  '180': 180,
  '0': 0,
};

type TestState =
  { status: 'idle' } | { status: 'testing' } | { status: 'ok' | 'fail'; message: string };

export function SettingsPage() {
  const { settings, status, error, load, save } = useSettingsStore();
  const [draft, setDraft] = useState<AppSettings | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const [token, setToken] = useState('');
  const [tokenConfigured, setTokenConfigured] = useState(false);
  const [permission, setPermission] = useState<{ allSites: boolean; origins: string[] } | null>(
    null,
  );
  const [security, setSecurity] = useState<SecurityStatusResult | null>(null);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityNotice, setSecurityNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'history' | null>(null);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      try {
        const [tokenStatus, permissionStatus, securityStatus] = await Promise.all([
          sendMessage<{ configured: boolean }>('security.aiTokenStatus', {}),
          sendMessage<{ allSites: boolean; origins: string[] }>('permissions.status', {}),
          sendMessage<SecurityStatusResult>('security.status', {}),
        ]);
        setTokenConfigured(tokenStatus.configured);
        setPermission(permissionStatus);
        setSecurity(securityStatus);
      } catch {
        // 设置页其余功能不受影响。
      }
    })();
  }, []);

  useEffect(() => {
    if (settings !== null) {
      setDraft(settings);
    }
  }, [settings]);

  if (draft === null) {
    return (
      <>
        <PageHeader title={messages.settings.title} description={messages.settings.description} />
        <Card className="px-6 py-10 text-center text-[12px] text-jp-muted">
          {status === 'error' && error !== null ? error : messages.common.loading}
        </Card>
      </>
    );
  }

  const patchAi = (patch: Partial<AppSettings['ai']>) => {
    setDraft((current) =>
      current === null ? current : { ...current, ai: { ...current.ai, ...patch } },
    );
  };
  const patchMatch = (patch: Partial<AppSettings['match']>) => {
    setDraft((current) =>
      current === null ? current : { ...current, match: { ...current.match, ...patch } },
    );
  };
  const patchPrivacy = (patch: Partial<AppSettings['privacy']>) => {
    setDraft((current) =>
      current === null ? current : { ...current, privacy: { ...current.privacy, ...patch } },
    );
  };
  const patchSecurity = (patch: Partial<AppSettings['security']>) => {
    setDraft((current) =>
      current === null ? current : { ...current, security: { ...current.security, ...patch } },
    );
  };

  async function handleSave() {
    if (draft === null) {
      return;
    }
    setFormError(null);
    setNotice(null);

    const parsed = AppSettingsSchema.safeParse(draft);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? messages.settings.validationError);
      return;
    }

    const saved = await save(parsed.data);
    if (saved) {
      setNotice(messages.settings.saved);
    }
  }

  async function saveToken() {
    setSecurityBusy(true);
    setSecurityNotice(null);
    try {
      const result = await sendMessage<{ configured: boolean }>('security.setAiToken', {
        token: token.trim() === '' ? null : token.trim(),
      });
      setTokenConfigured(result.configured);
      setToken('');
      setSecurityNotice(
        result.configured ? messages.settings.aiTokenSaved : messages.settings.aiTokenCleared,
      );
    } catch (caught) {
      setSecurityNotice(caught instanceof AppError ? caught.message : messages.settings.loadError);
    } finally {
      setSecurityBusy(false);
    }
  }

  async function revokeSites() {
    setSecurityBusy(true);
    try {
      const next = await sendMessage<{ allSites: boolean; origins: string[] }>(
        'permissions.revokeSites',
        {},
      );
      setPermission(next);
      setSecurityNotice(messages.settings.revoked);
    } catch (caught) {
      setSecurityNotice(caught instanceof AppError ? caught.message : messages.settings.loadError);
    } finally {
      setSecurityBusy(false);
    }
  }

  async function clearHistory() {
    setSecurityBusy(true);
    try {
      await sendMessage('history.clear', {});
      setSecurityNotice(messages.settings.historyCleared);
      setDialog(null);
    } catch (caught) {
      setSecurityNotice(caught instanceof AppError ? caught.message : messages.settings.loadError);
    } finally {
      setSecurityBusy(false);
    }
  }

  async function handleTest() {
    if (draft === null) {
      return;
    }
    setTest({ status: 'testing' });
    try {
      const result = await sendMessage<AiHealthResult>('ai.health', {
        baseUrl: draft.ai.baseUrl,
        timeoutMs: draft.ai.timeoutMs,
      });
      if (result.reachable) {
        setTest({
          status: 'ok',
          message: `${messages.settings.testOk} · ${result.latencyMs}ms${result.model === null ? '' : ` · ${result.model}`}`,
        });
      } else {
        setTest({
          status: 'fail',
          message: `${messages.settings.testFail} · ${result.error ?? messages.common.unknown}`,
        });
      }
    } catch (caught) {
      setTest({
        status: 'fail',
        message: caught instanceof AppError ? caught.message : messages.settings.testFail,
      });
    }
  }

  return (
    <>
      <PageHeader title={messages.settings.title} description={messages.settings.description} />

      <div className="space-y-4">
        <Card>
          <CardHeader
            title={messages.settings.aiSection}
            description={messages.settings.aiSectionHint}
            action={
              <Badge tone={draft.ai.enabled ? 'info' : 'neutral'}>
                {draft.ai.enabled ? 'ON' : 'OFF'}
              </Badge>
            }
          />
          <div className="space-y-4 px-5 py-4">
            <Toggle
              checked={draft.ai.enabled}
              onChange={(checked) => patchAi({ enabled: checked })}
              label={messages.settings.enabled}
              description={messages.settings.enabledHint}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={messages.settings.baseUrl}
                hint={messages.settings.baseUrlHint}
                value={draft.ai.baseUrl}
                onChange={(event) => patchAi({ baseUrl: event.target.value })}
                spellCheck={false}
              />
              <Input
                label={messages.settings.model}
                hint={messages.settings.modelHint}
                value={draft.ai.model}
                onChange={(event) => patchAi({ model: event.target.value })}
                spellCheck={false}
              />
              <Input
                label={messages.settings.timeout}
                hint={messages.settings.timeoutHint}
                type="number"
                min={1000}
                max={60000}
                step={1000}
                value={String(draft.ai.timeoutMs)}
                onChange={(event) => patchAi({ timeoutMs: Number(event.target.value) })}
              />
              <div className="flex items-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => void handleTest()}
                  loading={test.status === 'testing'}
                  icon={<IconRefresh width={14} height={14} />}
                >
                  {test.status === 'testing' ? messages.settings.testing : messages.settings.test}
                </Button>
              </div>
            </div>

            {test.status === 'ok' || test.status === 'fail' ? (
              <p
                className={`rounded-jp-control px-3 py-2 text-[11px] ${
                  test.status === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                }`}
                role="status"
              >
                {test.message}
              </p>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardHeader title={messages.settings.matchSection} />
          <div className="space-y-4 px-5 py-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={messages.settings.autoSelect}
                hint={messages.settings.autoSelectHint}
                type="number"
                min={0.5}
                max={0.99}
                step={0.01}
                value={String(draft.match.autoSelectThreshold)}
                onChange={(event) =>
                  patchMatch({ autoSelectThreshold: Number(event.target.value) })
                }
              />
              <Input
                label={messages.settings.minShow}
                hint={messages.settings.minShowHint}
                type="number"
                min={0}
                max={0.9}
                step={0.01}
                value={String(draft.match.minShowThreshold)}
                onChange={(event) => patchMatch({ minShowThreshold: Number(event.target.value) })}
              />
            </div>
            <Toggle
              checked={draft.match.learnFromEdits}
              onChange={(checked) => patchMatch({ learnFromEdits: checked })}
              label={messages.settings.learn}
              description={messages.settings.learnHint}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title={messages.settings.privacySection} />
          <div className="space-y-4 px-5 py-4">
            <Toggle
              checked={draft.privacy.storeValues}
              onChange={(checked) => patchPrivacy({ storeValues: checked })}
              label={messages.settings.storeValues}
              description={messages.settings.storeValuesHint}
            />
            <div className="max-w-xs">
              <Select
                label={messages.settings.retention}
                value={String(draft.privacy.retentionDays)}
                options={[
                  { value: '30', label: messages.settings.retention30 },
                  { value: '90', label: messages.settings.retention90 },
                  { value: '180', label: messages.settings.retention180 },
                  { value: '0', label: messages.settings.retentionForever },
                ]}
                onChange={(value) => patchPrivacy({ retentionDays: RETENTION_VALUES[value] ?? 90 })}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={messages.settings.securitySection} />
          <div className="space-y-4 px-5 py-4">
            <div className="max-w-xs">
              <Input
                label={messages.settings.autoLock}
                hint={messages.settings.autoLockHint}
                type="number"
                min={0}
                max={240}
                step={5}
                value={String(draft.security.autoLockMinutes)}
                onChange={(event) => patchSecurity({ autoLockMinutes: Number(event.target.value) })}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title={messages.settings.aiToken}
            description={messages.settings.aiTokenHint}
            action={
              <Badge tone={tokenConfigured ? 'success' : 'neutral'}>
                {tokenConfigured
                  ? messages.settings.aiTokenConfigured
                  : messages.settings.aiTokenNotConfigured}
              </Badge>
            }
          />
          <div className="flex flex-wrap items-end gap-3 px-5 py-4">
            <div className="min-w-[240px] flex-1">
              <Input
                label={messages.settings.aiToken}
                type="password"
                autoComplete="off"
                placeholder={messages.settings.aiTokenPlaceholder}
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
            </div>
            <Button
              onClick={() => void saveToken()}
              loading={securityBusy}
              disabled={security?.unlocked !== true}
            >
              {messages.settings.aiTokenSave}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setToken('');
                void saveToken();
              }}
              disabled={!tokenConfigured || security?.unlocked !== true}
            >
              {messages.settings.aiTokenClear}
            </Button>
          </div>
          {security?.unlocked === true ? null : (
            <p className="px-5 pb-4 text-[10px] text-amber-600">
              {messages.match.lockedDescription}{' '}
              <a className="underline" href="#/profile">
                {messages.match.goUnlock}
              </a>
            </p>
          )}
        </Card>

        <Card>
          <CardHeader
            title={messages.settings.permissionsTitle}
            description={messages.settings.permissionsHint}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-jp-text">{messages.settings.allSites}</span>
              <Badge tone={permission?.allSites === true ? 'warning' : 'success'}>
                {permission?.allSites === true
                  ? messages.settings.granted
                  : messages.settings.notGranted}
              </Badge>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void revokeSites()}
              loading={securityBusy}
              disabled={permission?.allSites !== true}
            >
              {messages.settings.revokeSites}
            </Button>
          </div>
          {securityNotice === null ? null : (
            <p className="border-t border-jp-border px-5 py-2 text-[11px] text-jp-success">
              {securityNotice}
            </p>
          )}
        </Card>

        <Card className="border-red-100">
          <CardHeader
            title={messages.settings.dangerTitle}
            description={messages.settings.dangerHint}
          />
          <div className="flex flex-wrap items-center justify-end gap-3 px-5 py-4">
            <Button variant="danger" size="sm" onClick={() => setDialog('history')}>
              {messages.settings.clearHistory}
            </Button>
          </div>
        </Card>

        <ConfirmDialog
          open={dialog === 'history'}
          title={messages.history.clearTitle}
          description={messages.history.clearDescription}
          confirmLabel={messages.settings.clearHistory}
          busy={securityBusy}
          onClose={() => setDialog(null)}
          onConfirm={() => void clearHistory()}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-jp-card border border-jp-border bg-white px-5 py-4">
          <div className="min-w-0 text-[11px]">
            {formError !== null ? (
              <p className="text-jp-danger" role="alert">
                {formError}
              </p>
            ) : error !== null ? (
              <p className="text-jp-danger" role="alert">
                {error}
              </p>
            ) : notice !== null ? (
              <p className="flex items-center gap-1.5 text-jp-success">
                <IconCheck width={13} height={13} />
                {notice}
              </p>
            ) : (
              <p className="text-jp-muted">{messages.app.localOnly}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(DEFAULT_SETTINGS);
                setNotice(null);
                setFormError(null);
              }}
            >
              {messages.settings.reset}
            </Button>
            <Button onClick={() => void handleSave()} loading={status === 'saving'}>
              {status === 'saving' ? messages.common.saving : messages.common.save}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
