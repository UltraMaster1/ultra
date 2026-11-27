import type { Placeholder } from "@/lib/spec/schema";

/**
 * Something the founder still has to fill in. Shown only in the builder preview, as a clearly
 * marked chip; a published app can never contain one (publishing is blocked), so on a public
 * page it renders nothing at all rather than a made-up value.
 */
export function PlaceholderChip({ value, preview }: { value: Placeholder; preview: boolean }) {
  if (!preview) return null;
  return (
    <span
      data-placeholder
      className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--app-accent)] bg-[var(--app-accent-soft)] px-2 py-1 text-sm font-medium text-[var(--app-fg)]"
    >
      <span aria-hidden className="size-1.5 rounded-full bg-[var(--app-accent)]" />
      <span className="sr-only">Needs your input: </span>
      {value.hint}
    </span>
  );
}
