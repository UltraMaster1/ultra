// Flat, abstract shapes in the app's own colours. No gradients, no stock photos, no people.
export function HeroArt() {
  return (
    <svg viewBox="0 0 400 320" className="h-auto w-full" aria-hidden focusable="false">
      <rect x="0" y="0" width="400" height="320" rx="28" fill="var(--app-surface)" />
      <rect x="32" y="40" width="176" height="240" rx="24" fill="var(--app-accent)" />
      <circle cx="292" cy="112" r="72" fill="var(--app-accent-soft)" />
      <rect x="232" y="200" width="136" height="80" rx="20" fill="var(--app-bg)" stroke="var(--app-border)" />
      <rect x="252" y="224" width="72" height="10" rx="5" fill="var(--app-accent)" />
      <rect x="252" y="246" width="96" height="10" rx="5" fill="var(--app-border)" />
    </svg>
  );
}
