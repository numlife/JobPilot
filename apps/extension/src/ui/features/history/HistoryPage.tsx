import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FillRecord, FillSession, HistoryStats, LearningStats } from '@/core/history/models';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Badge, type BadgeTone } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { EmptyState } from '@/ui/components/EmptyState';
import { PageHeader } from '@/ui/components/PageHeader';
import { Select } from '@/ui/components/Select';
import { IconClock, IconRefresh } from '@/ui/components/icons';
import { cn } from '@/ui/lib/cn';

interface Overview {
  sessions: FillSession[];
  stats: HistoryStats;
  learning: LearningStats;
  retentionDays: number;
}

interface Detail {
  session: FillSession | null;
  records: FillRecord[];
}

const STATE_TONES: Record<string, BadgeTone> = {
  verified: 'success',
  mismatch: 'warning',
  skipped: 'neutral',
  failed: 'danger',
  unsupported: 'warning',
};

const STATE_LABELS: Record<string, string> = {
  verified: messages.filling.stateVerified,
  mismatch: messages.filling.stateMismatch,
  skipped: messages.filling.stateSkipped,
  failed: messages.filling.stateFailed,
  unsupported: messages.filling.stateUnsupported,
};

const REASON_LABELS: Record<string, string> = {
  DANGEROUS_FIELD: '危险字段',
  NOT_FOUND: '页面字段已变化',
  HIDDEN: '不可见',
  DISABLED: '已禁用',
  READONLY: '只读',
  OPTION_NOT_FOUND: '选项不存在',
  TYPE_MISMATCH: '类型不匹配',
  SETTER_FAILED: '写入失败',
  VERIFY_FAILED: '回读不一致',
  CIRCUIT_OPEN: '连续失败已中止',
  CUSTOM_SELECT_FAILED: '组件不支持',
  UNSUPPORTED_CONTROL: '不支持的控件',
  MAX_LENGTH_TRUNCATED: '已截断',
};

function formatTime(ts: number | null): string {
  if (ts === null) {
    return '—';
  }
  return new Date(ts).toLocaleString('zh-CN', { hour12: false });
}

function download(file: { fileName: string; content: string; mimeType: string }): void {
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

function SessionRow({
  session,
  expanded,
  detail,
  onToggle,
  onDelete,
}: {
  session: FillSession;
  expanded: boolean;
  detail: Detail | null;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="px-5 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          className="min-w-0 flex-1 text-left"
          aria-expanded={expanded}
        >
          <p className="truncate text-[12px] font-medium text-jp-text">
            {session.host}
            <span className="ml-2 font-normal text-jp-muted">{session.path || '/'}</span>
          </p>
          <p className="mt-0.5 text-[10px] text-jp-muted">
            {formatTime(session.startedAt)} · {session.mode === 'fill' ? '填写' : '撤销'} ·{' '}
            {session.world === 'main' ? 'MAIN' : 'ISOLATED'}
          </p>
        </button>
        <div className="flex items-center gap-2">
          <Badge tone="success">
            {session.verified}/{session.total}
          </Badge>
          {session.failed > 0 ? <Badge tone="danger">{session.failed} 失败</Badge> : null}
          {session.mismatch > 0 ? <Badge tone="warning">{session.mismatch} 不一致</Badge> : null}
          <Button variant="ghost" size="sm" onClick={onDelete}>
            删除
          </Button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-3 rounded-jp-control border border-jp-border">
          {detail === null ? (
            <p className="px-3 py-4 text-[11px] text-jp-muted">{messages.common.loading}</p>
          ) : detail.records.length === 0 ? (
            <p className="px-3 py-4 text-[11px] text-jp-muted">{messages.history.noRecords}</p>
          ) : (
            <ul className="divide-y divide-jp-border">
              {detail.records.map((record) => (
                <li key={record.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <Badge tone={STATE_TONES[record.state] ?? 'neutral'}>
                    {STATE_LABELS[record.state] ?? record.state}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-jp-text">
                    {record.label}
                    {record.concept === null ? null : (
                      <span className="ml-1.5 text-jp-muted">{record.concept}</span>
                    )}
                  </span>
                  {record.edited ? <Badge tone="info">{messages.history.edited}</Badge> : null}
                  {record.confidence === null ? null : (
                    <span className="text-[10px] tabular-nums text-jp-muted">
                      {Math.round(record.confidence * 100)}%
                    </span>
                  )}
                  {record.reason === null ? null : (
                    <span
                      className={cn(
                        'text-[10px]',
                        record.state === 'failed' ? 'text-jp-danger' : 'text-amber-600',
                      )}
                    >
                      {REASON_LABELS[record.reason] ?? record.reason}
                    </span>
                  )}
                  {record.evidencePath === null ? null : (
                    <span className="w-full truncate text-[10px] text-jp-muted">
                      {record.evidencePath}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </li>
  );
}

export function HistoryPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [host, setHost] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [dialog, setDialog] = useState<'clear' | 'learning' | 'delete' | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await sendMessage<Overview>('history.list', { limit: 100 });
      setOverview(data);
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

  const hosts = useMemo(() => {
    const set = new Set((overview?.sessions ?? []).map((session) => session.host));
    return [...set].filter((item) => item !== '');
  }, [overview]);

  const sessions = useMemo(() => {
    const list = overview?.sessions ?? [];
    return host === 'all' ? list : list.filter((session) => session.host === host);
  }, [overview, host]);

  async function toggle(session: FillSession) {
    if (expanded === session.id) {
      setExpanded(null);
      setDetail(null);
      return;
    }
    setExpanded(session.id);
    setDetail(null);
    try {
      const data = await sendMessage<Detail>('history.detail', { id: session.id });
      setDetail(data);
    } catch {
      setDetail({ session: null, records: [] });
    }
  }

  async function confirmAction() {
    if (dialog === null) {
      return;
    }
    setBusy(true);
    try {
      if (dialog === 'clear') {
        await sendMessage('history.clear', {});
        setNotice(messages.history.cleared);
      } else if (dialog === 'learning') {
        await sendMessage('history.clearLearning', {});
        setNotice(messages.history.learningCleared);
      } else if (dialog === 'delete' && pendingId !== null) {
        await sendMessage('history.delete', { id: pendingId });
        setNotice(messages.history.deleted);
        if (expanded === pendingId) {
          setExpanded(null);
          setDetail(null);
        }
      }
      setDialog(null);
      setPendingId(null);
      await load();
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.history.loadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function exportHistory() {
    try {
      const file = await sendMessage<{ fileName: string; content: string; mimeType: string }>(
        'history.export',
        {},
      );
      download(file);
      setNotice(messages.history.exported);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.history.loadFailed);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title={messages.history.title} description={messages.history.description} />
        <Card className="p-8">
          <p className="text-[12px] text-jp-muted">{messages.common.loading}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={messages.history.title}
        description={messages.history.description}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void exportHistory()}
              disabled={(overview?.sessions.length ?? 0) === 0}
            >
              {messages.history.export}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void load()}
              icon={<IconRefresh width={14} height={14} />}
            >
              {messages.common.refresh}
            </Button>
          </div>
        }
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

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-[10px] text-jp-muted">{messages.history.totalSessions}</p>
          <p className="mt-1.5 text-[20px] font-medium text-jp-text">
            {overview?.stats.sessions ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] text-jp-muted">{messages.history.verifiedFields}</p>
          <p className="mt-1.5 text-[20px] font-medium text-jp-success">
            {overview?.stats.verified ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] text-jp-muted">{messages.history.learned}</p>
          <p className="mt-1.5 text-[20px] font-medium text-jp-text">
            {overview?.learning.count ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] text-jp-muted">{messages.history.lastFill}</p>
          <p className="mt-1.5 truncate text-[12px] font-medium text-jp-text">
            {formatTime(overview?.stats.lastFilledAt ?? null)}
          </p>
        </Card>
      </div>

      <Card className="mb-4">
        <CardHeader
          title={messages.history.learningTitle}
          description={messages.history.learningHint}
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDialog('learning')}
              disabled={(overview?.learning.count ?? 0) === 0}
            >
              {messages.history.clearLearning}
            </Button>
          }
        />
        <div className="flex flex-wrap gap-6 px-5 py-3 text-[11px] text-jp-muted">
          <span>
            {messages.history.learnCount}：
            <span className="ml-1 text-jp-text">{overview?.learning.count ?? 0}</span>
          </span>
          <span>
            {messages.history.lastLearned}：{formatTime(overview?.learning.lastUpdatedAt ?? null)}
          </span>
          <span>
            {messages.history.retention}：
            {overview?.retentionDays === 0
              ? messages.history.retentionForever
              : `${overview?.retentionDays ?? 0} ${messages.history.retentionDays}`}
          </span>
        </div>
      </Card>

      <Card>
        <CardHeader
          title={messages.history.title}
          action={
            <div className="flex items-center gap-2">
              <div className="w-44">
                <Select
                  label=""
                  value={host}
                  options={[
                    { value: 'all', label: messages.history.allHosts },
                    ...hosts.map((item) => ({ value: item, label: item })),
                  ]}
                  onChange={setHost}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDialog('clear')}
                disabled={(overview?.sessions.length ?? 0) === 0}
              >
                {messages.history.clear}
              </Button>
            </div>
          }
        />
        {sessions.length === 0 ? (
          <EmptyState
            title={messages.history.emptyTitle}
            description={messages.history.emptyDescription}
            icon={<IconClock width={20} height={20} />}
          />
        ) : (
          <ul className="divide-y divide-jp-border">
            {sessions.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                expanded={expanded === session.id}
                detail={expanded === session.id ? detail : null}
                onToggle={() => void toggle(session)}
                onDelete={() => {
                  setPendingId(session.id);
                  setDialog('delete');
                }}
              />
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={dialog === 'clear'}
        title={messages.history.clearTitle}
        description={messages.history.clearDescription}
        confirmLabel={messages.history.clear}
        busy={busy}
        onClose={() => setDialog(null)}
        onConfirm={() => void confirmAction()}
      />
      <ConfirmDialog
        open={dialog === 'learning'}
        title={messages.history.clearLearning}
        description={messages.history.learningHint}
        confirmLabel={messages.history.clearLearning}
        busy={busy}
        onClose={() => setDialog(null)}
        onConfirm={() => void confirmAction()}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        title={messages.history.deleteTitle}
        description={messages.history.deleteDescription}
        confirmLabel={messages.profile.deleteConfirm}
        busy={busy}
        onClose={() => {
          setDialog(null);
          setPendingId(null);
        }}
        onConfirm={() => void confirmAction()}
      />
    </div>
  );
}
