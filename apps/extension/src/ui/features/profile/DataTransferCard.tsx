import { useRef, useState } from 'react';
import { AppError } from '@/core/shared/errors';
import { sendMessage } from '@/infra/messaging/client';
import type { ExportedFileResult } from '@/infra/messaging/protocol';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { Input } from '@/ui/components/Input';
import { Modal } from '@/ui/components/Modal';

function download(file: ExportedFileResult): void {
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

function messageOf(caught: unknown, fallback: string): string {
  return caught instanceof AppError ? caught.message : fallback;
}

export function DataTransferCard({
  profileId,
  profileName,
  onImported,
}: {
  profileId: string;
  profileName: string;
  onImported: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [plainDialog, setPlainDialog] = useState<'export' | 'import' | null>(null);
  const [backupMode, setBackupMode] = useState<'export' | 'import' | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [pendingImport, setPendingImport] = useState<string | null>(null);

  const reset = () => {
    setError(null);
    setNotice(null);
  };

  async function exportJson() {
    setPlainDialog(null);
    setBusy(true);
    reset();
    try {
      const file = await sendMessage<ExportedFileResult>('profile.export', {
        id: profileId,
        format: 'json',
      });
      download(file);
      setNotice(`已导出 ${file.fileName}`);
    } catch (caught) {
      setError(messageOf(caught, '导出失败'));
    } finally {
      setBusy(false);
    }
  }

  async function exportEncrypted() {
    setBusy(true);
    reset();
    try {
      const file = await sendMessage<ExportedFileResult>('profile.export', {
        id: profileId,
        format: 'encrypted',
        passphrase,
      });
      download(file);
      setBackupMode(null);
      setPassphrase('');
      setNotice(`已导出加密备份 ${file.fileName}`);
    } catch (caught) {
      setError(messageOf(caught, '导出失败'));
    } finally {
      setBusy(false);
    }
  }

  async function runImport(content: string, format: 'json' | 'encrypted', pass?: string) {
    setBusy(true);
    reset();
    try {
      await sendMessage('profile.import', {
        content,
        format,
        ...(pass === undefined ? {} : { passphrase: pass }),
        name: `${profileName}-导入`,
      });
      setPlainDialog(null);
      setBackupMode(null);
      setPendingImport(null);
      setPassphrase('');
      setNotice('导入成功，已创建新的资料版本');
      onImported();
    } catch (caught) {
      setPlainDialog(null);
      setError(messageOf(caught, '导入失败'));
    } finally {
      setBusy(false);
    }
  }

  async function onFileSelected(file: File | undefined) {
    if (file === undefined) {
      return;
    }
    reset();
    try {
      const content = await file.text();
      const parsed: unknown = JSON.parse(content);
      const format =
        typeof parsed === 'object' && parsed !== null && 'format' in parsed
          ? parsed.format
          : undefined;

      if (format === 'jobpilot-backup') {
        setPendingImport(content);
        setPassphrase('');
        setBackupMode('import');
      } else if (format === 'jobpilot-profile') {
        setPendingImport(content);
        setPlainDialog('import');
      } else {
        setError('无法识别的文件格式');
      }
    } catch {
      setError('文件不是合法的 JSON');
    } finally {
      if (fileInput.current !== null) {
        fileInput.current.value = '';
      }
    }
  }

  return (
    <>
      <Card>
        <CardHeader
          title="导入与导出"
          description="明文导出包含敏感信息；加密备份使用独立口令，不导出资料库主密钥。"
        />
        <div className="flex flex-wrap items-center gap-2 px-5 py-4">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              reset();
              setPlainDialog('export');
            }}
          >
            导出明文 JSON
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              reset();
              setPassphrase('');
              setBackupMode('export');
            }}
          >
            导出加密备份
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              reset();
              fileInput.current?.click();
            }}
          >
            导入资料
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => void onFileSelected(event.target.files?.[0])}
          />
        </div>
        {notice !== null ? <p className="px-5 pb-4 text-[11px] text-jp-success">{notice}</p> : null}
        {error !== null ? (
          <p className="px-5 pb-4 text-[11px] text-jp-danger" role="alert">
            {error}
          </p>
        ) : null}
      </Card>

      <ConfirmDialog
        open={plainDialog === 'export'}
        title="导出明文资料？"
        description="文件包含姓名、手机号、证件号等明文信息。请仅在受控设备上保存，导出后及时删除。"
        confirmLabel="导出明文"
        busy={busy}
        onConfirm={() => void exportJson()}
        onClose={() => setPlainDialog(null)}
      />

      <ConfirmDialog
        open={plainDialog === 'import'}
        title="导入明文资料？"
        description="将创建一个新的资料版本，不会覆盖现有版本。"
        confirmLabel="导入"
        busy={busy}
        onConfirm={() => {
          if (pendingImport !== null) {
            void runImport(pendingImport, 'json');
          }
        }}
        onClose={() => {
          setPlainDialog(null);
          setPendingImport(null);
        }}
      />

      <Modal
        open={backupMode !== null}
        title={backupMode === 'export' ? '导出加密备份' : '导入加密备份'}
        description="备份口令独立于资料库解锁口令，至少 8 个字符。"
        onClose={() => {
          setBackupMode(null);
          setPassphrase('');
          setPendingImport(null);
        }}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setBackupMode(null);
                setPassphrase('');
                setPendingImport(null);
              }}
            >
              取消
            </Button>
            <Button
              size="sm"
              loading={busy}
              onClick={() => {
                if (backupMode === 'export') {
                  void exportEncrypted();
                } else if (pendingImport !== null) {
                  void runImport(pendingImport, 'encrypted', passphrase);
                }
              }}
            >
              {backupMode === 'export' ? '导出' : '导入'}
            </Button>
          </>
        }
      >
        <Input
          label="备份口令"
          type="password"
          value={passphrase}
          onChange={(event) => setPassphrase(event.target.value)}
          autoComplete="new-password"
          autoFocus
        />
        {error !== null ? (
          <p className="text-[11px] text-jp-danger" role="alert">
            {error}
          </p>
        ) : null}
      </Modal>
    </>
  );
}
