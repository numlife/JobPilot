import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { Link } from 'react-router-dom';
import type { FillSession, HistoryStats, LearningStats } from '@/core/history/models';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import type { AiHealthResult, PingResult, SecurityStatusResult } from '@/infra/messaging/protocol';
import type { Profile } from '@/core/profile/models';
import { Badge } from '@/ui/components/Badge';
import { Card, CardHeader } from '@/ui/components/Card';
import { EmptyState } from '@/ui/components/EmptyState';
import { PageHeader } from '@/ui/components/PageHeader';
import { IconClock } from '@/ui/components/icons';
import { Button } from '@/ui/components/Button';

interface BuildInfo {
  version: string;
  manifest: number;
  browser: string;
  protocol: number;
  permissions: string;
}

function readBuildInfo(ping: PingResult | null): BuildInfo {
  const manifest = browser.runtime.getManifest();
  return {
    version: ping?.version ?? '—',
    manifest: manifest.manifest_version,
    browser: import.meta.env.BROWSER,
    protocol: ping?.protocolVersion ?? 0,
    permissions: manifest.permissions?.join(' · ') ?? '—',
  };
}

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: 'neutral' | 'success' | 'warning';
}) {
  return (
    <Card className="h-full p-5">
      <p className="text-[11px] text-jp-muted">{label}</p>
      <p className="mt-2 text-[20px] font-medium leading-tight text-jp-text">{value}</p>
      <div className="mt-2">
        <Badge tone={tone}>{hint}</Badge>
      </div>
    </Card>
  );
}

export function OverviewPage() {
  const [ping, setPing] = useState<PingResult | null>(null);
  const [health, setHealth] = useState<AiHealthResult | null>(null);
  const [libraryValue, setLibraryValue] = useState<string>(messages.overview.libraryValue);
  const [libraryHint, setLibraryHint] = useState('点击「个人资料」创建');
  const [historyStats, setHistoryStats] = useState<HistoryStats | null>(null);
  const [learningStats, setLearningStats] = useState<LearningStats | null>(null);
  const [recentSessions, setRecentSessions] = useState<FillSession[]>([]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const result = await sendMessage<PingResult>('app.ping', {});
        if (!cancelled) {
          setPing(result);
        }
      } catch {
        if (!cancelled) {
          setPing(null);
        }
      }

      try {
        const result = await sendMessage<AiHealthResult>('ai.health', {});
        if (!cancelled) {
          setHealth(result);
        }
      } catch {
        if (!cancelled) {
          setHealth(null);
        }
      }

      try {
        const overview = await sendMessage<{
          sessions: FillSession[];
          stats: HistoryStats;
          learning: LearningStats;
        }>('history.list', { limit: 3 });
        if (!cancelled) {
          setHistoryStats(overview.stats);
          setLearningStats(overview.learning);
          setRecentSessions(overview.sessions);
        }
      } catch {
        // 历史统计失败不影响概览其他部分。
      }

      try {
        const status = await sendMessage<SecurityStatusResult>('security.status', {});
        if (cancelled) {
          return;
        }
        if (!status.initialized) {
          setLibraryValue(messages.overview.libraryValue);
          setLibraryHint('点击「个人资料」创建');
        } else if (!status.unlocked) {
          setLibraryValue('已加密');
          setLibraryHint('待解锁');
        } else {
          const list = await sendMessage<Profile[]>('profile.list', {});
          if (!cancelled) {
            setLibraryValue(
              list.length === 0 ? messages.overview.libraryValue : `${list.length} 个版本`,
            );
            setLibraryHint(messages.overview.libraryHint);
          }
        }
      } catch {
        if (!cancelled) {
          setLibraryValue(messages.overview.libraryValue);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const build = readBuildInfo(ping);
  const aiConnected = health?.reachable === true;
  const aiValue = aiConnected ? messages.overview.aiOn : messages.overview.aiOff;

  const quickLinks = [
    {
      to: '/profile',
      title: messages.overview.quickProfile,
      hint: messages.overview.quickProfileHint,
    },
    { to: '/match', title: messages.overview.quickMatch, hint: messages.overview.quickMatchHint },
    { to: '/fill', title: messages.overview.quickFill, hint: messages.overview.quickFillHint },
  ];

  return (
    <>
      <PageHeader title={messages.overview.title} description={messages.overview.description} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={messages.overview.library}
          value={libraryValue}
          hint={libraryHint}
          tone="warning"
        />
        <StatCard
          label={messages.overview.ai}
          value={aiValue}
          hint={health?.model ?? messages.overview.aiHint}
          tone={aiConnected ? 'success' : 'neutral'}
        />
        <StatCard
          label={messages.overview.lastFill}
          value={
            historyStats === null || historyStats.lastFilledAt === null
              ? messages.overview.noFill
              : new Date(historyStats.lastFilledAt).toLocaleDateString('zh-CN')
          }
          hint={messages.overview.lastFillHint.replace(
            '{count}',
            String(historyStats?.sessions ?? 0),
          )}
          tone={historyStats?.lastFilledAt === null ? 'neutral' : 'success'}
        />
        <StatCard
          label={messages.overview.learned}
          value={String(learningStats?.count ?? 0)}
          hint={messages.overview.learnedHint}
          tone="neutral"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader title={messages.overview.quickStart} />
          <ol className="divide-y divide-jp-border">
            {quickLinks.map((step, index) => (
              <li key={step.title}>
                <Link
                  to={step.to}
                  className="flex gap-3 px-5 py-4 transition-colors hover:bg-jp-bg"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-jp-primary-soft text-[10px] font-medium text-jp-primary">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-jp-text">{step.title}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-jp-muted">{step.hint}</p>
                  </div>
                  <span className="ml-auto self-center text-jp-muted">›</span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="h-full">
          <CardHeader title={messages.overview.build} />
          <dl className="divide-y divide-jp-border text-[11px]">
            {[
              [messages.overview.buildVersion, build.version],
              [messages.overview.buildManifest, `MV${build.manifest}`],
              [messages.overview.buildBrowser, build.browser],
              [messages.overview.buildProtocol, `v${build.protocol}`],
              [messages.overview.buildPermissions, build.permissions],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 px-5 py-2.5">
                <dt className="text-jp-muted">{label}</dt>
                <dd className="text-right font-medium text-jp-text">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title={messages.overview.activity}
          action={
            <Link to="/history">
              <Button variant="ghost" size="sm">
                {messages.nav.history} ›
              </Button>
            </Link>
          }
        />
        {recentSessions.length === 0 ? (
          <EmptyState
            icon={<IconClock width={18} height={18} />}
            title={messages.overview.activityEmpty}
            description={messages.overview.activityEmptyHint}
          />
        ) : (
          <ul className="divide-y divide-jp-border">
            {recentSessions.map((session) => (
              <li key={session.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] text-jp-text">
                    {session.host}
                    <span className="ml-2 text-jp-muted">{session.path || '/'}</span>
                  </p>
                  <p className="text-[10px] text-jp-muted">
                    {new Date(session.startedAt).toLocaleString('zh-CN', { hour12: false })}
                  </p>
                </div>
                <Badge tone="success">
                  {session.verified}/{session.total}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
