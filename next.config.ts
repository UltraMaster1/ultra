import type { NextConfig } from "next";

// Read at build time: Vercel builds with the production settings, so these match what runs.
const apps = (process.env.APPS_DOMAIN ?? "ultraapps.com").toLowerCase();

const common = [
  // Auth codes and tokens in URLs must never leak to third parties via the Referer header.
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // No includeSubDomains/preload until both domains are verified to serve HTTPS everywhere.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];
// The preview host (and preview.localhost for dev/tests) may be framed, but only by the builder:
// its frame-ancestors is set per request in proxy.ts. Every other host keeps frame-ancestors 'none'.
const PREVIEW_HOST = `preview\\.(${apps.replaceAll(".", "\\.")}|localhost)(:\\d+)?`;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Titles and descriptions go in <head> for every client, not streamed into <body>: founders'
  // apps must show correct link previews (WhatsApp, iMessage, Slack) and be read by every crawler.
  htmlLimitedBots: /.*/,
  // Tailwind CSS v4 runs as a Turbopack loader. Without this rule no utilities are generated.
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: common },
      // Everywhere except the preview host: never framed by anyone.
      {
        source: "/:path*",
        missing: [{ type: "host", value: PREVIEW_HOST }],
        // frame-ancestors lives in the per-request policy set by proxy.ts.
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
    ];
  },
};

export default nextConfig;
