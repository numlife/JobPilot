import type { ReactNode, SVGProps } from 'react';

export type IconProps = SVGProps<SVGSVGElement>;

interface IconShellProps extends IconProps {
  children: ReactNode;
}

function IconShell({ children, ...props }: IconShellProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconGrid(props: IconProps) {
  return (
    <IconShell {...props}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </IconShell>
  );
}

export function IconUser(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5.2 20c0-3.3 3.1-5.8 6.8-5.8s6.8 2.5 6.8 5.8" />
    </IconShell>
  );
}

export function IconFile(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M7 3.5h6.5L18 8v12.5H7z" />
      <path d="M13.5 3.5V8H18" />
      <path d="M9.5 12.5h5M9.5 16h5" />
    </IconShell>
  );
}

export function IconSpark(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M11 3.5l1.6 4.3 4.4 1.5-4.4 1.5L11 15.1 9.4 10.8 5 9.3l4.4-1.5z" />
      <path d="M17.5 14.5l.8 2 2.2.8-2.2.8-.8 2-.8-2-2.2-.8 2.2-.8z" />
    </IconShell>
  );
}

export function IconWand(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M5 19l9.5-9.5" />
      <path d="M14 5l1 2.4 2.4 1.1L15 9.5 14 12l-1-2.5-2.4-1.1L13 7.5z" />
      <path d="M18.5 13l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
    </IconShell>
  );
}

export function IconClock(props: IconProps) {
  return (
    <IconShell {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.5V12l3 1.8" />
    </IconShell>
  );
}

export function IconSliders(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="15" cy="17" r="2" />
    </IconShell>
  );
}

export function IconArrowUpRight(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M7 17L17 7M9.5 7H17v7.5" />
    </IconShell>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4.5V10h-5.5" />
    </IconShell>
  );
}

export function IconShield(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M12 3.2l7 2.9v6c0 4.4-3 7.9-7 8.8-4-.9-7-4.4-7-8.8v-6z" />
      <path d="M9 12.2l2 2 4-4.2" />
    </IconShell>
  );
}

export function IconLock(props: IconProps) {
  return (
    <IconShell {...props}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </IconShell>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <IconShell {...props}>
      <path d="M5 12.5l4.2 4L19 6.8" />
    </IconShell>
  );
}

export function IconSpinner(props: IconProps) {
  return (
    <IconShell {...props} className={`animate-spin ${props.className ?? ''}`}>
      <path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5" />
    </IconShell>
  );
}
