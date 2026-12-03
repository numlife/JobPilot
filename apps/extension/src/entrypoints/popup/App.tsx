import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { messages } from '@/i18n/zh-CN';
import { sendMessage } from '@/infra/messaging/client';
import type { AiHealthResult, SecurityStatusResult } from '@/infra/messaging/protocol';
import type { MatchRunResult } from '@/core/matching/types';
import { AppError } from '@/core/shared/errors';
import type { Profile } from '@/core/profile/models';
import { Badge } from '@/ui/components/Badge';
import { Button } from '@/ui/components/Button';
import { Card } from '@/ui/components/Card';
import { Logo } from '@/ui/components/Logo';
import {
  IconArrowUpRight,
  IconLock,
  IconRefresh,
  IconShield,
  IconSpark,
} from '@/ui/components/icons';
import { cn } from '@/ui/lib/cn';

interface PageInfo {
  title: string | null;
  host: string | null;
  tabId: number | null;
}

function StatusRow({
  label,
  value,
  dotClassName,
  hint,
}: {
  label: string;
  value: string;
  dotClassName: string;
  hint?: string | undefined;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="text-[11px] text-jp-muted">{label}</p>
        {hint === undefined ? null : (
          <p className="mt-0.5 truncate text-[10px] text-slate-400">{hint}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className={cn('h-1.5 w-1.5 rounded-full', dotClassName)} />
        <span className="text-[11px] font-medium text-jp-text">{value}</span>
      </div>
    </div>
  );
}

interface AiStatusView {
  value: string;
  dot: string;
  hint: string | undefined;
}

function resolveAiStatus(health: AiHealthResult | null, checking: boolean): AiStatusView {
  if (checking) {
    return { value: messages.popup.aiChecking, dot: 'bg-amber-400', hint: undefined };
  }
  if (health?.reachable === true) {
    return {
      value: messages.popup.aiConnected,
      dot: 'bg-jp-success',
      hint: health.model ?? undefined,
    };
  }
  return {
    value: messages.popup.aiDisconnected,
    dot: 'bg-slate-300',
    hint: undefined,
  };
}

export function App() {
  const version = browser.runtime.getManifest().version;
  const [page, setPage] = useState<PageInfo>({ title: null, host: null, tabId: null });
  const [health, setHealth] = useState<AiHealthResult | null>(null);
  const [checking, setChecking] = useState(true);
  const [profileLabel, setProfileLabel] = useState<string>(messages.popup.profileEmpty);
  const [match, setMatch] = useState<MatchRunResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  async function refreshHealth() {
    setChecking(true);
    try {
      const result = await sendMessage<AiHealthResult>('ai.health', {});
      setHealth(result);
    } catch {
      setHealth({
        reachable: false,
        latencyMs: 0,
        status: null,
        version: null,
        model: null,
        error: '后台服务未响应',
      });
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const tabs = await browser.tabs.query({ active: true, currentWindow: true });
        const tab = tabs[0];
        if (tab === undefined) {
          return;
        }
        const rawUrl = tab.url ?? '';
        let host: string | null = null;
        try {
          host = rawUrl === '' ? null : new URL(rawUrl).host;
        } catch {
          host = null;
        }
        setPage({ title: tab.title ?? null, host, tabId: tab.id ?? null });
      } catch {
        setPage({ title: null, host: null, tabId: null });
      }
    })();

    void refreshHealth();

    void (async () => {
      try {
        const status = await sendMessage<SecurityStatusResult>('security.status', {});
        if (!status.initialized) {
          setProfileLabel(messages.popup.profileEmpty);
          return;
        }
        if (!status.unlocked) {
          setProfileLabel('已加密 · 待解锁');
          return;
        }
        const list = await sendMessage<Profile[]>('profile.list', {});
        setProfileLabel(list.length === 0 ? messages.popup.profileEmpty : `${list.length} 个版本`);
      } catch {
        setProfileLabel(messages.popup.profileEmpty);
      }
    })();
  }, []);

  async function openDashboard(hash = '') {
    await browser.tabs.create({ url: browser.runtime.getURL(`/dashboard.html${hash}`) });
    window.close();
  }

  async function scanPage() {
    if (page.tabId === null) {
      setScanError(messages.popup.tabUnavailable);
      return;
    }
    setScanning(true);
    setScanError(null);
    try {
      const report = await sendMessage<MatchRunResult>('match.run', { tabId: page.tabId }, 30000);
      setMatch(report);
    } catch (caught) {
      setScanError(caught instanceof AppError ? caught.message : messages.popup.scanFailed);
    } finally {
      setScanning(false);
    }
  }

  const ai = resolveAiStatus(health, checking);

  return (
    <div className="flex min-h-[520px] flex-col bg-jp-bg">
      <header className="flex items-center justify-between border-b border-jp-border bg-white px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Logo size={30} />
          <div>
            <p className="text-[14px] font-medium leading-tight text-jp-text">
              {messages.app.name}
            </p>
            <p className="text-[10px] text-jp-muted">{messages.app.tagline}</p>
          </div>
        </div>
        <Badge tone="neutral">v{version}</Badge>
      </header>

      <main className="flex-1 space-y-3 px-5 py-4">
        <Card className="p-4">
          <p className="text-[10px] font-medium tracking-wide text-jp-muted">
            {messages.popup.currentPage}
          </p>
          <p className="mt-1.5 truncate text-[13px] font-medium text-jp-text">
            {page.title ?? messages.popup.noTitle}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-jp-muted">
            {page.host ?? messages.popup.unreadable}
          </p>
        </Card>

        <Card className="divide-y divide-jp-border">
          <StatusRow
            label={messages.popup.ai}
            value={ai.value}
            dotClassName={ai.dot}
            hint={ai.hint}
          />
          <StatusRow
            label={messages.popup.profile}
            value={profileLabel}
            dotClassName="bg-slate-300"
          />
        </Card>

        {scanError !== null ? (
          <p
            className="rounded-jp-control bg-red-50 px-3 py-2 text-[11px] text-jp-danger"
            role="alert"
          >
            {scanError}
          </p>
        ) : null}

        {match !== null ? (
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-jp-text">{messages.popup.matchResult}</p>
              <Badge tone={match.summary.degraded ? 'warning' : 'success'}>
                {match.summary.matched}/{match.summary.total}
              </Badge>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[15px] font-medium text-jp-text">{match.summary.matched}</p>
                <p className="text-[9px] text-jp-muted">{messages.match.matched}</p>
              </div>
              <div>
                <p className="text-[15px] font-medium text-jp-text">
                  {match.summary.highConfidence}
                </p>
                <p className="text-[9px] text-jp-muted">{messages.match.high}</p>
              </div>
              <div>
                <p className="text-[15px] font-medium text-jp-text">{match.summary.needsReview}</p>
                <p className="text-[9px] text-jp-muted">{messages.match.review}</p>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() => void openDashboard('#/match')}
              >
                {messages.popup.viewResult}
              </Button>
              <Button size="sm" className="flex-1" onClick={() => void openDashboard('#/fill')}>
                {messages.popup.goFill}
              </Button>
            </div>
          </Card>
        ) : null}

        <div className="space-y-2 pt-1">
          <Button
            variant="secondary"
            className="w-full"
            disabled={page.tabId === null || scanning}
            onClick={() => void openDashboard(`#/capture?tabId=${page.tabId}`)}
          >
            采集已填简历
          </Button>
          <Button
            className="w-full"
            onClick={() => void scanPage()}
            loading={scanning}
            icon={<IconSpark width={14} height={14} />}
          >
            {scanning
              ? messages.popup.scanning
              : match === null
                ? messages.popup.matchAction
                : messages.popup.rematch}
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => void openDashboard()}
            icon={<IconArrowUpRight width={14} height={14} />}
          >
            {messages.popup.openConsole}
          </Button>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => void refreshHealth()}
            loading={checking}
            icon={<IconRefresh width={14} height={14} />}
          >
            {messages.common.refresh}
          </Button>
        </div>

        <Card className="flex items-start gap-2 p-3">
          <IconShield width={15} height={15} className="mt-0.5 shrink-0 text-jp-primary" />
          <p className="text-[10px] leading-relaxed text-jp-muted">
            不上传简历 · 不自动提交 · AI 可选
          </p>
        </Card>

        <p className="px-1 text-[10px] leading-relaxed text-jp-muted">{messages.popup.hint}</p>
      </main>

      <footer className="border-t border-jp-border bg-white px-5 py-3">
        <div className="flex items-center gap-1.5 text-[10px] text-jp-muted">
          <IconLock width={12} height={12} />
          <span>{messages.app.localOnly}</span>
        </div>
      </footer>
    </div>
  );
}
