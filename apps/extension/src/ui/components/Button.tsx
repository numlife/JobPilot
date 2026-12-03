import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/ui/lib/cn';
import { IconSpinner } from './icons';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-jp-control font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jp-primary/30 disabled:cursor-not-allowed disabled:opacity-50';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-jp-primary text-white hover:bg-jp-primary-hover',
  secondary: 'border border-jp-border bg-white text-jp-text hover:bg-jp-bg',
  ghost: 'text-jp-muted hover:bg-jp-bg hover:text-jp-text',
  danger: 'bg-jp-danger text-white hover:bg-red-700',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-4 text-[13px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <IconSpinner width={14} height={14} /> : icon}
      <span>{children}</span>
    </button>
  );
}
