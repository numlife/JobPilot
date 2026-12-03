export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="JobPilot"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="#2563EB" />
      <path d="M32 12L45 32H36V50H28V32H19L32 12Z" fill="#FFFFFF" strokeLinejoin="round" />
    </svg>
  );
}
