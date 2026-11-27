"use client";

// Any unexpected failure while rendering an app page: say what happened and offer the fix.
export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-[32px] font-semibold tracking-tight">This page didn’t load</h1>
      <p className="max-w-[45ch] text-muted-foreground">Something went wrong on our side. Your connection is fine. Trying again usually fixes it.</p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground transition-transform duration-[120ms] active:scale-[0.98]"
      >
        Try again
      </button>
    </main>
  );
}
