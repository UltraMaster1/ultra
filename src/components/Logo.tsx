import { BRAND } from "@/config/brand";

type Props = { size?: number; withWordmark?: boolean; className?: string };

// The Ultra mark: one stroke, square terminals, a cursor block as the only accent.
// Source of truth: design/logo/ultra-mark.svg.
export function Logo({ size = 28, withWordmark = true, className }: Props) {
  return (
    <span className={`inline-flex items-center gap-[0.35em] text-foreground ${className ?? ""}`}>
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden={withWordmark} role={withWordmark ? undefined : "img"} aria-label={withWordmark ? undefined : BRAND.name}>
        <path d="M16 10v24a16 16 0 0 0 32 0v-6" stroke="currentColor" strokeWidth={8} />
        <rect x={44} y={10} width={8} height={10} className="fill-primary" />
      </svg>
      {withWordmark && (
        <span className="font-display font-semibold tracking-tight lowercase" style={{ fontSize: Math.round(size * 0.72) }}>
          {BRAND.name}
        </span>
      )}
    </span>
  );
}
