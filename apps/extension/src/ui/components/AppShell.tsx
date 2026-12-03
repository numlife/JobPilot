import type { ComponentType } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { browser } from 'wxt/browser';
import { messages } from '@/i18n/zh-CN';
import { cn } from '@/ui/lib/cn';
import { Logo } from './Logo';
import {
  IconCheck,
  IconClock,
  IconFile,
  IconGrid,
  IconLock,
  IconSliders,
  IconSpark,
  IconUser,
  IconWand,
  type IconProps,
} from './icons';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<IconProps>;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: messages.nav.overview, icon: IconGrid, end: true },
  { to: '/profile', label: messages.nav.profile, icon: IconUser },
  { to: '/resume', label: messages.nav.resume, icon: IconFile },
  { to: '/match', label: messages.nav.match, icon: IconSpark },
  { to: '/fill', label: messages.nav.fill, icon: IconCheck },
  { to: '/generate', label: messages.nav.generate, icon: IconWand },
  { to: '/history', label: messages.nav.history, icon: IconClock },
  { to: '/settings', label: messages.nav.settings, icon: IconSliders },
];

export function AppShell() {
  const version = browser.runtime.getManifest().version;

  return (
    <div className="flex min-h-screen bg-jp-bg text-jp-text">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-jp-border bg-white">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <Logo size={30} />
          <div className="min-w-0">
            <p className="text-[14px] font-medium leading-tight">{messages.app.name}</p>
            <p className="truncate text-[10px] text-jp-muted">{messages.app.tagline}</p>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 px-3" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end ?? false}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-jp-control px-3 py-2 text-[13px] transition-colors',
                    isActive
                      ? 'bg-jp-primary-soft font-medium text-jp-primary'
                      : 'text-jp-muted hover:bg-jp-bg hover:text-jp-text',
                  )
                }
              >
                <Icon width={16} height={16} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-jp-border px-5 py-4">
          <div className="flex items-center gap-2 text-[10px] text-jp-muted">
            <IconLock width={13} height={13} />
            <span>{messages.app.localOnly}</span>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-400">
            {messages.common.version} {version}
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-jp-border bg-white px-8">
          <p className="text-[11px] text-jp-muted">{messages.app.noTelemetry}</p>
          <div className="flex items-center gap-2 text-[11px] text-jp-muted">
            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-jp-success" />
            {messages.app.name} v{version}
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-8 py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
