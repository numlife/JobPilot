import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { computeCompleteness } from '@/core/profile/completeness';
import type { Profile, ProfileBundle } from '@/core/profile/models';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Badge } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { EmptyState } from '@/ui/components/EmptyState';
import { Input } from '@/ui/components/Input';
import { Modal } from '@/ui/components/Modal';
import { PageHeader } from '@/ui/components/PageHeader';
import { IconFile, IconRefresh } from '@/ui/components/icons';

interface ProfileRow {
  profile: Profile;
  completeness: number;
  captureCount: number;
  missing: string[];
}

interface ExportedFile {
  fileName: string;
  content: string;
  mimeType: string;
}

function download(file: ExportedFile): void {
  const blob = new Blob([file.content], { type: file.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('zh-CN');
}

export function ResumePage() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'duplicate' | 'delete' | 'import' | 'create' | null>(null);
  const [target, setTarget] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importEncrypted, setImportEncrypted] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await sendMessage<Profile[]>('profile.list', {});
      const detailed = await Promise.all(
        list.map(async (profile) => {
          const bundle = await sendMessage<ProfileBundle>('profile.get', { id: profile.id });
          const completeness = computeCompleteness(bundle);
          return {
            profile,
            completeness: completeness.score,
            captureCount: bundle.capturedFields?.length ?? 0,
            missing: completeness.missing,
          };
        }),
      );
      setRows(detailed);
      setError(null);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.history.loadFailed);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(action: () => Promise<void>, success?: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (success !== undefined) {
        setNotice(success);
      }
      setDialog(null);
      await load();
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.history.loadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file: File) {
    const content = await file.text();
    setImportContent(content);
    setPassphrase('');
    let encrypted = false;
    try {
      const parsed: unknown = JSON.parse(content);
      encrypted =
        typeof parsed === 'object' &&
        parsed !== null &&
        (parsed as { format?: unknown }).format === 'jobpilot-backup';
    } catch {
      setError(messages.resumePage.importFailed);
      return;
    }
    setImportEncrypted(encrypted);
    setDialog('import');
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader
          title={messages.resumePage.title}
          description={messages.resumePage.description}
        />
        <Card className="p-8">
          <p className="text-[12px] text-jp-muted">{messages.common.loading}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={messages.resumePage.title}
        description={messages.resumePage.description}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileRef.current?.click()}
              icon={<IconFile width={14} height={14} />}
            >
              {messages.resumePage.importButton}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setName(`我的简历 ${rows.length + 1}`);
                setRole('');
                setDialog('create');
              }}
            >
              {messages.resumePage.create}
            </Button>
          </div>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file !== undefined) {
            void handleFile(file);
          }
        }}
      />

      {error === null ? null : (
        <Card className="mb-4 border-red-100 bg-red-50/60 p-4">
          <p className="text-[12px] text-jp-danger" role="alert">
            {error}
          </p>
        </Card>
      )}
      {notice === null ? null : (
        <Card className="mb-4 border-emerald-100 bg-emerald-50/60 p-4">
          <p className="text-[12px] text-jp-success">{notice}</p>
        </Card>
      )}

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            title={messages.resumePage.emptyTitle}
            description={messages.resumePage.emptyDescription}
            icon={<IconFile width={20} height={20} />}
            action={
              <Link to="/profile">
                <Button size="sm">{messages.resumePage.create}</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <Card>
          <CardHeader
            title={messages.resumePage.title}
            description={messages.resumePage.createHint}
            action={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void load()}
                icon={<IconRefresh width={14} height={14} />}
              >
                {messages.common.refresh}
              </Button>
            }
          />
          <ul className="divide-y divide-jp-border">
            {rows.map(({ profile, completeness, captureCount }) => (
              <li key={profile.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[13px] font-medium text-jp-text">{profile.name}</p>
                    {profile.isDefault === 1 ? (
                      <Badge tone="success">{messages.resumePage.defaultBadge}</Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-jp-muted">
                    {profile.targetRole ?? '未设置目标岗位'} · {messages.resumePage.updatedAt}{' '}
                    {formatDate(profile.updatedAt)}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-jp-primary"
                        style={{ width: `${completeness}%` }}
                      />
                    </div>
                    <span className="text-[10px] tabular-nums text-jp-muted">
                      {messages.resumePage.completeness} {completeness}%
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {captureCount > 0 ? (
                    <Link to={`/capture?profileId=${profile.id}`}>
                      <Button variant="secondary" size="sm">
                        查看采集资料（{captureCount}）
                      </Button>
                    </Link>
                  ) : null}
                  <Button variant="secondary" size="sm" onClick={() => navigate('/profile')}>
                    {messages.resumePage.edit}
                  </Button>
                  {profile.isDefault === 1 ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void act(async () => {
                          await sendMessage('profile.setDefault', { id: profile.id });
                        }, messages.profile.metaSaved)
                      }
                    >
                      {messages.resumePage.setDefault}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setTarget(profile);
                      setName(`${profile.name} 副本`);
                      setDialog('duplicate');
                    }}
                  >
                    {messages.resumePage.duplicate}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void act(async () => {
                        const file = await sendMessage<ExportedFile>('profile.export', {
                          id: profile.id,
                          format: 'json',
                        });
                        download(file);
                      }, messages.history.exported)
                    }
                  >
                    {messages.resumePage.export}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-2 text-jp-danger hover:bg-red-50"
                    onClick={() => {
                      setTarget(profile);
                      setDialog('delete');
                    }}
                  >
                    {messages.resumePage.remove}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={dialog === 'create'}
        title={messages.resumePage.create}
        onClose={() => setDialog(null)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {messages.common.cancel}
            </Button>
            <Button
              loading={busy}
              disabled={name.trim() === ''}
              onClick={() =>
                void act(async () => {
                  await sendMessage('profile.create', {
                    name: name.trim(),
                    targetRole: role.trim() === '' ? null : role.trim(),
                  });
                  navigate('/profile');
                })
              }
            >
              {messages.resumePage.create}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input
            label={messages.profile.name}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            label={messages.profile.targetRole}
            value={role}
            onChange={(event) => setRole(event.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={dialog === 'duplicate'}
        title={messages.resumePage.duplicateTitle}
        onClose={() => setDialog(null)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {messages.common.cancel}
            </Button>
            <Button
              loading={busy}
              disabled={name.trim() === ''}
              onClick={() =>
                void act(async () => {
                  if (target === null) {
                    return;
                  }
                  await sendMessage('profile.duplicate', { id: target.id, name: name.trim() });
                }, messages.resumePage.imported)
              }
            >
              {messages.resumePage.duplicate}
            </Button>
          </div>
        }
      >
        <Input
          label={messages.resumePage.duplicateName}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Modal>

      <Modal
        open={dialog === 'import'}
        title={messages.resumePage.importTitle}
        description={messages.resumePage.importHint}
        onClose={() => setDialog(null)}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDialog(null)}>
              {messages.common.cancel}
            </Button>
            <Button
              loading={busy}
              disabled={importEncrypted && passphrase === ''}
              onClick={() =>
                void act(async () => {
                  await sendMessage('profile.import', {
                    content: importContent,
                    format: importEncrypted ? 'encrypted' : 'json',
                    ...(importEncrypted && passphrase !== '' ? { passphrase } : {}),
                  });
                  setImportContent('');
                }, messages.resumePage.imported)
              }
            >
              {messages.resumePage.importButton}
            </Button>
          </div>
        }
      >
        {importEncrypted ? (
          <Input
            label={messages.security.passphrase}
            type="password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
        ) : (
          <p className="text-[12px] text-jp-muted">{messages.resumePage.importHint}</p>
        )}
      </Modal>

      <ConfirmDialog
        open={dialog === 'delete'}
        title={messages.resumePage.deleteTitle}
        description={messages.resumePage.deleteDescription}
        confirmLabel={messages.profile.deleteConfirm}
        busy={busy}
        onClose={() => setDialog(null)}
        onConfirm={() =>
          void act(async () => {
            if (target === null) {
              return;
            }
            await sendMessage('profile.delete', { id: target.id });
          }, messages.history.deleted)
        }
      />
    </div>
  );
}
