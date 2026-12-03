import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppError } from '@/core/shared/errors';
import { conceptLabel } from '@/core/matching/pipeline';
import type { FieldMatch, MatchRunResult } from '@/core/matching/types';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import { Badge } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card, CardHeader } from '@/ui/components/Card';
import { EmptyState } from '@/ui/components/EmptyState';
import { PageHeader } from '@/ui/components/PageHeader';
import { IconArrowUpRight, IconCheck, IconSpark } from '@/ui/components/icons';
import { cn } from '@/ui/lib/cn';

type Filter = 'all' | 'high' | 'review' | 'unmatched';

const UNMATCHED_LABELS: Record<string, string> = {
  NO_EVIDENCE: messages.match.noEvidence,
  TYPE_MISMATCH: messages.match.typeMismatch,
  AMBIGUOUS: messages.match.ambiguous,
  NO_CANDIDATE: messages.match.noCandidate,
};

const TIER_LABELS: Record<number, string> = {
  1: messages.match.tier1,
  2: messages.match.tier2,
  3: messages.match.tier3,
};

function confidenceTone(match: FieldMatch): 'success' | 'warning' | 'neutral' {
  if (match.concept === null || match.values.length === 0) {
    return 'neutral';
  }
  if (match.needsReview || match.ambiguous) {
    return 'warning';
  }
  return 'success';
}

function MatchRow({ match }: { match: FieldMatch }) {
  const matched = match.concept !== null && match.values.length > 0;
  const tone = confidenceTone(match);
  const percent = Math.round(match.confidence * 100);
  const primary = match.values[0];
  const secondary = match.values[1];

  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
      <div className="min-w-0 sm:w-56 sm:shrink-0">
        <p className="truncate text-[13px] font-medium text-jp-text" title={match.label}>
          {match.label}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {match.concept === null ? (
            <Badge tone="neutral">{messages.match.unmatched}</Badge>
          ) : (
            <Badge tone="info">{conceptLabel(match.concept)}</Badge>
          )}
          {match.tier === null ? null : (
            <span className="text-[10px] text-jp-muted">{TIER_LABELS[match.tier] ?? '—'}</span>
          )}
          {match.ambiguous ? <Badge tone="warning">{messages.match.ambiguous}</Badge> : null}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        {primary === undefined ? (
          <p className="text-[12px] text-jp-muted">
            {UNMATCHED_LABELS[match.unmatchedReason ?? 'NO_CANDIDATE'] ??
              messages.match.noCandidate}
          </p>
        ) : (
          <>
            <p className="break-words text-[13px] leading-relaxed text-jp-text">
              {primary.display}
            </p>
            {secondary === undefined ? null : (
              <p className="mt-1 break-words text-[11px] leading-relaxed text-jp-muted">
                备选：{secondary.display}
              </p>
            )}
            <p className="mt-1.5 flex items-center gap-1 text-[10px] text-jp-muted">
              <span>{messages.match.evidence}</span>
              <span className="truncate" title={primary.path}>
                {primary.path}
              </span>
            </p>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:w-36 sm:justify-end">
        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
          <div
            className={cn(
              'h-full rounded-full',
              tone === 'success' && 'bg-jp-success',
              tone === 'warning' && 'bg-amber-400',
              tone === 'neutral' && 'bg-slate-300',
            )}
            style={{ width: `${matched ? Math.max(percent, 4) : 0}%` }}
          />
        </div>
        <span className="w-9 text-right text-[11px] tabular-nums text-jp-muted">
          {matched ? `${percent}%` : '—'}
        </span>
      </div>
    </li>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <Card className="p-4">
      <p className="text-[10px] text-jp-muted">{label}</p>
      <p className={cn('mt-1.5 text-[20px] font-medium leading-tight', tone)}>{value}</p>
    </Card>
  );
}

export function MatchPage() {
  const [result, setResult] = useState<MatchRunResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async () => {
    try {
      const last = await sendMessage<MatchRunResult | null>('match.last', {});
      setResult(last);
    } catch {
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAgain() {
    setRunning(true);
    setError(null);
    try {
      const next = await sendMessage<MatchRunResult>(
        'match.run',
        result === null ? {} : { tabId: result.tabId },
        30000,
      );
      setResult(next);
    } catch (caught) {
      setError(caught instanceof AppError ? caught : new AppError('E_INTERNAL', '匹配失败'));
    } finally {
      setRunning(false);
    }
  }

  const counts = useMemo(() => {
    const matches = result?.matches ?? [];
    return {
      all: matches.length,
      high: matches.filter(
        (match) =>
          match.concept !== null &&
          match.values.length > 0 &&
          !match.needsReview &&
          !match.ambiguous,
      ).length,
      review: matches.filter(
        (match) =>
          match.concept !== null &&
          match.values.length > 0 &&
          (match.needsReview || match.ambiguous),
      ).length,
      unmatched: matches.filter((match) => match.concept === null || match.values.length === 0)
        .length,
    };
  }, [result]);

  const visible = useMemo(() => {
    const matches = result?.matches ?? [];
    if (filter === 'high') {
      return matches.filter(
        (match) =>
          match.concept !== null &&
          match.values.length > 0 &&
          !match.needsReview &&
          !match.ambiguous,
      );
    }
    if (filter === 'review') {
      return matches.filter(
        (match) =>
          match.concept !== null &&
          match.values.length > 0 &&
          (match.needsReview || match.ambiguous),
      );
    }
    if (filter === 'unmatched') {
      return matches.filter((match) => match.concept === null || match.values.length === 0);
    }
    return matches;
  }, [result, filter]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader title={messages.match.title} description={messages.match.description} />
        <Card className="p-8">
          <p className="text-[12px] text-jp-muted">{messages.common.loading}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={messages.match.title}
        description={messages.match.description}
        actions={
          <div className="flex items-center gap-2">
            <Link to="/scan">
              <Button variant="ghost" size="sm" icon={<IconArrowUpRight width={14} height={14} />}>
                {messages.match.openScan}
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void runAgain()}
              loading={running}
              icon={<IconSpark width={14} height={14} />}
            >
              {running ? messages.match.running : messages.match.run}
            </Button>
            <Link to="/fill">
              <Button size="sm" icon={<IconCheck width={14} height={14} />}>
                {messages.nav.fill}
              </Button>
            </Link>
          </div>
        }
      />

      {error === null ? null : (
        <Card className="mb-4 border-red-100 bg-red-50/60 p-4">
          <p className="text-[12px] font-medium text-jp-danger">
            {error.message || messages.match.runFailed}
          </p>
          {error.code === 'E_CRYPTO_LOCKED' || error.code === 'E_CRYPTO_NOT_INITIALIZED' ? (
            <Link to="/profile" className="mt-2 inline-block">
              <Button size="sm" variant="secondary">
                {messages.match.goUnlock}
              </Button>
            </Link>
          ) : null}
          {error.code === 'E_PROFILE_NOT_FOUND' ? (
            <Link to="/profile" className="mt-2 inline-block">
              <Button size="sm" variant="secondary">
                {messages.match.goProfile}
              </Button>
            </Link>
          ) : null}
        </Card>
      )}

      {result === null ? (
        <Card>
          <EmptyState
            title={messages.match.emptyTitle}
            description={messages.match.emptyDescription}
            icon={<IconSpark width={20} height={20} />}
          />
        </Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label={messages.match.matched}
              value={counts.all - counts.unmatched}
              tone="text-jp-text"
            />
            <StatCard label={messages.match.high} value={counts.high} tone="text-jp-success" />
            <StatCard label={messages.match.review} value={counts.review} tone="text-amber-600" />
            <StatCard
              label={messages.match.unmatched}
              value={counts.unmatched}
              tone="text-jp-muted"
            />
          </div>

          <Card className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 p-4 text-[11px] text-jp-muted">
            <span className="truncate">
              {messages.match.pageLabel}：
              <span className="text-jp-text">{result.page.title || result.page.host}</span>
            </span>
            <span>
              {messages.match.duration} {result.summary.durationMs} ms
            </span>
            <Badge
              tone={
                result.summary.degraded ? 'warning' : result.summary.aiUsed ? 'success' : 'neutral'
              }
            >
              {result.summary.aiUsed
                ? result.summary.degraded
                  ? messages.match.aiDegraded
                  : messages.match.aiUsed
                : messages.match.aiLocal}
            </Badge>
            <span className="ml-auto">{messages.match.notice}</span>
          </Card>

          <Card>
            <CardHeader
              title={messages.match.title}
              action={
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['all', messages.match.filterAll],
                      ['high', messages.match.filterHigh],
                      ['review', messages.match.filterReview],
                      ['unmatched', messages.match.filterUnmatched],
                    ] as Array<[Filter, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px] transition-colors',
                        filter === key
                          ? 'bg-jp-primary-soft text-jp-primary'
                          : 'text-jp-muted hover:bg-slate-50',
                      )}
                    >
                      {label} {counts[key]}
                    </button>
                  ))}
                </div>
              }
            />
            {visible.length === 0 ? (
              <p className="px-5 py-10 text-center text-[12px] text-jp-muted">
                {messages.common.empty}
              </p>
            ) : (
              <ul className="divide-y divide-jp-border">
                {visible.map((match) => (
                  <MatchRow key={match.fieldId} match={match} />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
