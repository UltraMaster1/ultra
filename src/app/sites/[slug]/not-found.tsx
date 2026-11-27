import { BRAND } from "@/config/brand";

// Shown for an app address that doesn't exist (or isn't published), and for missing pages inside
// an app. It can't use the app's own colours (there may be no app), so it is plain and neutral.
export default function SiteNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-[32px] font-semibold tracking-tight">Nothing here</h1>
      <p className="max-w-[45ch] text-muted-foreground">This address doesn’t lead to a page, or the app isn’t live yet. Check the link and try again.</p>
      <a href="https://getultra.com" className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
        Made with {BRAND.name}
      </a>
    </main>
  );
}
