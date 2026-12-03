import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { FieldDescriptor, FieldOption } from '@jobpilot/shared';
import { normalizeDate } from '@/core/filling/verify';
import type { FillAction, FillFieldResult, FillReport } from '@/core/filling/schema';
import { conceptLabel } from '@/core/matching/pipeline';
import type { FieldMatch, MatchRunResult } from '@/core/matching/types';
import { AppError } from '@/core/shared/errors';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import type { ScanReport } from '@/infra/messaging/protocol';
import { Badge, type BadgeTone } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { EmptyState } from '@/ui/components/EmptyState';
import { Select } from '@/ui/components/Select';
import { PageHeader } from '@/ui/components/PageHeader';
import { IconCheck, IconRefresh } from '@/ui/components/icons';
import { cn } from '@/ui/lib/cn';

interface Row {
  match: FieldMatch;
  descriptor: FieldDescriptor | null;
  selected: boolean;
  values: string[];
  display: string;
  edited: boolean;
}

const STATE_TONES: Record<FillFieldResult['state'], BadgeTone> = {
  verified: 'success',
  mismatch: 'warning',
  skipped: 'neutral',
  failed: 'danger',
  unsupported: 'warning',
};

const STATE_LABELS: Record<FillFieldResult['state'], string> = {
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
  MAX_LENGTH_TRUNCATED: '已按上限截断',
};

function buildRows(match: MatchRunResult | null, fields: Map<string, FieldDescriptor>): Row[] {
  if (match === null) {
    return [];
  }
  const rows: Row[] = [];
  for (const item of match.matches) {
    if (item.concept === null || item.values.length === 0) {
      continue;
    }
    const descriptor = fields.get(item.fieldId) ?? null;
    const hasValue = descriptor?.hasValue === true;
    const control = descriptor?.control ?? item.control;
    const rawDisplay = item.values[0]?.display ?? '';
    const rawValue = item.values[0]?.value ?? '';
    // 单值自定义下拉：资料里是「杭州、上海」，页面只能选一个，预览也只显示第一个。
    const single = control === 'custom-select' && (descriptor?.options.length ?? 0) === 0;
    const display = single ? (rawDisplay.split(/[、,，/]/)[0]?.trim() ?? rawDisplay) : rawDisplay;
    const value = single ? (rawValue.split(/[、,，/]/)[0]?.trim() ?? rawValue) : rawValue;
    rows.push({
      match: item,
      descriptor,
      selected: !hasValue && !item.ambiguous && !item.needsReview,
      values: [value],
      display,
      edited: false,
    });
  }
  return rows;
}

function optionsOf(row: Row): FieldOption[] {
  return row.descriptor?.options ?? [];
}

function Editor({
  row,
  onChange,
}: {
  row: Row;
  onChange: (next: { values: string[]; display: string }) => void;
}) {
  const control = row.descriptor?.control ?? row.match.control;
  const options = optionsOf(row);
  const className =
    'h-9 w-full rounded-jp-control border border-jp-border bg-white px-3 text-[13px] text-jp-text outline-none transition focus:border-jp-primary focus:ring-2 focus:ring-jp-primary/15';

  if (
    (control === 'select' || control === 'radio' || control === 'custom-select') &&
    options.length > 0
  ) {
    const current = options.some((option) => option.value === row.values[0]) ? row.values[0] : '';
    return (
      <select
        className={className}
        value={current ?? ''}
        aria-label={row.match.label}
        onChange={(event) => {
          const option = options.find((item) => item.value === event.target.value);
          if (option !== undefined) {
            onChange({ values: [option.value], display: option.label });
          }
        }}
      >
        <option value="">{messages.filling.checkOptions}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  if (control === 'checkbox' && options.length > 0) {
    const selected = new Set(row.values);
    return (
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={row.match.label}>
        {options.map((option) => {
          const active = selected.has(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                const next = new Set(selected);
                if (active) {
                  next.delete(option.value);
                } else {
                  next.add(option.value);
                }
                const values = [...next];
                onChange({
                  values,
                  display: options
                    .filter((item) => values.includes(item.value))
                    .map((item) => item.label)
                    .join('、'),
                });
              }}
              className={cn(
                'rounded-full border px-2.5 py-1 text-[11px] transition-colors',
                active
                  ? 'border-jp-primary bg-jp-primary-soft text-jp-primary'
                  : 'border-jp-border bg-white text-jp-muted hover:bg-jp-bg',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    );
  }

  if (control === 'textarea' || control === 'contenteditable') {
    return (
      <textarea
        className="min-h-[64px] w-full resize-y rounded-jp-control border border-jp-border bg-white px-3 py-2 text-[13px] leading-relaxed text-jp-text outline-none transition focus:border-jp-primary focus:ring-2 focus:ring-jp-primary/15"
        value={row.display}
        aria-label={row.match.label}
        onChange={(event) =>
          onChange({ values: [event.target.value], display: event.target.value })
        }
      />
    );
  }

  const type = control === 'date' ? 'date' : 'text';
  const value = control === 'date' ? (normalizeDate(row.display) ?? row.display) : row.display;
  return (
    <input
      type={type}
      className={className}
      value={value}
      aria-label={row.match.label}
      onChange={(event) => onChange({ values: [event.target.value], display: event.target.value })}
    />
  );
}

function ResultRow({ result }: { result: FillFieldResult }) {
  return (
    <li className="flex flex-col gap-1 px-5 py-2.5 sm:flex-row sm:items-start sm:gap-3">
      <div className="flex w-56 shrink-0 items-center gap-2">
        <Badge tone={STATE_TONES[result.state]}>{STATE_LABELS[result.state]}</Badge>
        <span className="truncate text-[12px] text-jp-text" title={result.label}>
          {result.label}
        </span>
      </div>
      <div className="min-w-0 flex-1 text-[11px] leading-relaxed text-jp-muted">
        <span>
          {messages.filling.expected}：{result.expected || '—'}
        </span>
        <span className="ml-3">
          {messages.filling.actual}：{result.actual || '—'}
        </span>
        {result.reason === null ? null : (
          <span className="ml-3 text-amber-600">
            {REASON_LABELS[result.reason] ?? result.reason}
          </span>
        )}
      </div>
    </li>
  );
}

export function FillPage() {
  const [match, setMatch] = useState<MatchRunResult | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [report, setReport] = useState<FillReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [last, scan, lastFill] = await Promise.all([
        sendMessage<MatchRunResult | null>('match.last', {}),
        sendMessage<ScanReport | null>('scan.last', {}),
        sendMessage<FillReport | null>('fill.last', {}),
      ]);
      const fields = new Map((scan?.fields ?? []).map((field) => [field.fieldId, field]));
      setMatch(last);
      setRows(buildRows(last, fields));
      setReport(lastFill);
    } catch {
      setMatch(null);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedCount = rows.filter((row) => row.selected).length;
  const reviewCount = rows.filter((row) => row.match.needsReview || row.match.ambiguous).length;

  const actions = useMemo<FillAction[]>(() => {
    return rows
      .filter((row) => row.selected)
      .map((row) => ({
        fieldId: row.match.fieldId,
        label: row.match.label,
        control: row.descriptor?.control ?? row.match.control,
        concept: row.match.concept,
        values: row.values.filter((value) => value !== ''),
        display: row.display,
      }))
      .filter((action) => action.values.length > 0);
  }, [rows]);

  function updateRow(fieldId: string, next: { values: string[]; display: string }) {
    setRows((current) =>
      current.map((row) =>
        row.match.fieldId === fieldId
          ? { ...row, values: next.values, display: next.display, edited: true, selected: true }
          : row,
      ),
    );
  }

  function select(mode: 'high' | 'all' | 'none') {
    setRows((current) =>
      current.map((row) => {
        if (mode === 'none') {
          return { ...row, selected: false };
        }
        if (mode === 'all') {
          return { ...row, selected: true };
        }
        return {
          ...row,
          selected:
            !row.match.needsReview && !row.match.ambiguous && row.descriptor?.hasValue !== true,
        };
      }),
    );
  }

  async function submit() {
    if (match === null) {
      return;
    }
    if (actions.length === 0) {
      setError(messages.filling.noSelection);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await sendMessage<FillReport>(
        'fill.run',
        { tabId: match.tabId, actions },
        30000,
      );
      setReport(result);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.filling.runFailed);
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (report?.undo === null || report?.undo === undefined) {
      return;
    }
    setUndoing(true);
    setError(null);
    try {
      const result = await sendMessage<FillReport>(
        'fill.undo',
        { token: report.undo.token },
        20000,
      );
      setReport(result);
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.filling.undoFailed);
    } finally {
      setUndoing(false);
    }
  }

  async function rescan() {
    if (match === null) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await sendMessage<MatchRunResult>('match.run', { tabId: match.tabId }, 30000);
      setMatch(next);
      const scan = await sendMessage<ScanReport | null>('scan.last', {});
      const fields = new Map((scan?.fields ?? []).map((field) => [field.fieldId, field]));
      setRows(buildRows(next, fields));
    } catch (caught) {
      setError(caught instanceof AppError ? caught.message : messages.match.runFailed);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title={messages.filling.title} description={messages.filling.description} />
        <Card className="p-8">
          <p className="text-[12px] text-jp-muted">{messages.common.loading}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl pb-24">
      <PageHeader
        title={messages.filling.title}
        description={messages.filling.description}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/match">
              <Button variant="ghost" size="sm">
                {messages.filling.goMatch}
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void rescan()}
              loading={busy}
              icon={<IconRefresh width={14} height={14} />}
            >
              {messages.filling.rescan}
            </Button>
            <Button
              size="sm"
              onClick={() => void submit()}
              loading={busy}
              disabled={actions.length === 0}
              icon={<IconCheck width={14} height={14} />}
            >
              {busy
                ? messages.filling.filling
                : `${messages.filling.fillSelected} (${actions.length})`}
            </Button>
          </div>
        }
      />

      {error === null ? null : (
        <Card className="mb-4 border-red-100 bg-red-50/60 p-4">
          <p className="text-[12px] font-medium text-jp-danger" role="alert">
            {error}
          </p>
        </Card>
      )}

      {report !== null ? (
        <Card className="mb-4">
          <CardHeader
            title={messages.filling.resultTitle}
            description={
              report.kind === 'undo'
                ? messages.filling.undoDone
                : `${report.summary.verified}/${report.summary.total} · ${report.summary.durationMs} ms · ${
                    report.world === 'main'
                      ? messages.filling.worldMain
                      : messages.filling.worldIsolated
                  }`
            }
            action={
              report.undo === null || report.undo === undefined ? null : (
                <Button variant="secondary" size="sm" onClick={() => void undo()} loading={undoing}>
                  {undoing ? messages.filling.undoing : messages.filling.undo}
                </Button>
              )
            }
          />
          {report.results.length === 0 ? (
            <p className="px-5 py-6 text-center text-[12px] text-jp-muted">
              {messages.common.empty}
            </p>
          ) : (
            <ul className="divide-y divide-jp-border">
              {report.results.map((result) => (
                <ResultRow key={`${result.fieldId}-${result.state}`} result={result} />
              ))}
            </ul>
          )}
          {report.undo === null || report.undo === undefined ? null : (
            <p className="border-t border-jp-border px-5 py-2 text-[10px] text-jp-muted">
              {messages.filling.undoExpires} · {report.undo.count} 个字段
            </p>
          )}
        </Card>
      ) : null}

      {match === null || rows.length === 0 ? (
        <Card>
          <EmptyState
            title={messages.filling.emptyTitle}
            description={messages.filling.emptyDescription}
            icon={<IconCheck width={20} height={20} />}
            action={
              <Link to="/match">
                <Button size="sm">{messages.filling.goMatch}</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge tone="neutral">
              {messages.filling.available} {rows.length}
            </Badge>
            <Badge tone="success">
              {messages.filling.selected} {selectedCount}
            </Badge>
            <Badge tone="warning">
              {messages.filling.review} {reviewCount}
            </Badge>
            <div className="ml-auto flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => select('high')}>
                {messages.filling.selectHigh}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => select('all')}>
                {messages.filling.selectAll}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => select('none')}>
                {messages.filling.clear}
              </Button>
            </div>
          </div>

          <Card>
            <ul className="divide-y divide-jp-border">
              {rows.map((row) => {
                const primary =
                  row.match.values.find((value) => value.display === row.display) ??
                  row.match.values[0];
                const hasValue = row.descriptor?.hasValue === true;
                return (
                  <li key={row.match.fieldId} className="flex gap-3 px-5 py-4">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0 rounded border-jp-border accent-jp-primary"
                      checked={row.selected}
                      aria-label={`选择 ${row.match.label}`}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((item) =>
                            item.match.fieldId === row.match.fieldId
                              ? { ...item, selected: event.target.checked }
                              : item,
                          ),
                        )
                      }
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13px] font-medium text-jp-text">{row.match.label}</p>
                        <Badge tone="info">{conceptLabel(row.match.concept)}</Badge>
                        {row.match.needsReview ? (
                          <Badge tone="warning">{messages.filling.review}</Badge>
                        ) : null}
                        {row.match.ambiguous ? (
                          <Badge tone="warning">{messages.match.ambiguous}</Badge>
                        ) : null}
                        {hasValue ? (
                          <Badge tone="neutral">{messages.filling.pageHasValue}</Badge>
                        ) : null}
                        {row.edited ? (
                          <Badge tone="success">{messages.filling.userEdited}</Badge>
                        ) : null}
                        <span className="ml-auto text-[11px] tabular-nums text-jp-muted">
                          {Math.round(row.match.confidence * 100)}%
                        </span>
                      </div>
                      {row.match.values.length > 1 ? (
                        <Select
                          label={`选择 ${row.match.label} 的资料来源`}
                          value={primary?.evidenceId ?? ''}
                          options={row.match.values.map((value) => ({
                            value: value.evidenceId,
                            label: `${value.display.slice(0, 100)} · ${value.path}`,
                          }))}
                          onChange={(evidenceId) => {
                            const candidate = row.match.values.find(
                              (value) => value.evidenceId === evidenceId,
                            );
                            if (candidate !== undefined)
                              updateRow(row.match.fieldId, {
                                values: [candidate.value],
                                display: candidate.display,
                              });
                          }}
                        />
                      ) : null}
                      <Editor row={row} onChange={(next) => updateRow(row.match.fieldId, next)} />
                      {primary === undefined ? null : (
                        <p className="truncate text-[10px] text-jp-muted" title={primary.path}>
                          {messages.match.evidence}：{primary.path} · {messages.filling.editHint}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <p className="mt-4 text-[11px] text-jp-muted">{messages.filling.noSubmit}</p>
        </>
      )}
    </div>
  );
}
