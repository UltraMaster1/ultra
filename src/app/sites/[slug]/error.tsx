"use client";

// Any unexpected failure while rendering an app page: say what happened and offer the fix.
// Neutral colours: the app's own theme may be what failed, and Ultra's blue isn't the app's brand.
export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-white px-6 text-center text-neutral-900 dark:bg-neutral-950 dark:text-neutral-50">
      <h1 className="text-[32px] font-semibold tracking-tight">This page didn’t load</h1>
      <p className="max-w-[45ch] text-neutral-600 dark:text-neutral-400">Something went wrong on our side. Your connection is fine. Trying again usually fixes it.</p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex min-h-11 items-center rounded-full bg-neutral-900 px-6 font-semibold text-white transition-transform duration-[120ms] ease-out active:scale-[0.98] motion-reduce:transition-none dark:bg-white dark:text-neutral-900"
      >
        Try again
      </button>
    </main>
  );
}
