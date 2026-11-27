import Link from "next/link";
import type { ReactNode } from "react";

const base =
  "inline-flex min-h-11 items-center justify-center rounded-full px-6 text-base font-semibold transition-[transform,background-color] duration-[120ms] ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-accent)]";

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${base} bg-[var(--app-accent)] text-[var(--app-accent-fg)] hover:opacity-90`}>
      {children}
    </Link>
  );
}

export function SecondaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${base} border border-[var(--app-border)] text-[var(--app-fg)] hover:bg-[var(--app-surface)]`}>
      {children}
    </Link>
  );
}
