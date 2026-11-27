import type { NextConfig } from "next";

// Read at build time: Vercel builds with the production settings, so these match what runs.
const root = (process.env.ROOT_DOMAIN ?? "getultra.com").toLowerCase();
const apps = (process.env.APPS_DOMAIN ?? "ultraapps.com").toLowerCase();

const common = [
  // Auth codes and tokens in URLs must never leak to third parties via the Referer header.
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // No includeSubDomains/preload until both domains are verified to serve HTTPS everywhere.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];
const PREVIEW_HOST = `preview\\.${apps.replaceAll(".", "\\.")}`;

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
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
      // The builder's live preview may be framed only by the builder itself.
      {
        source: "/:path*",
        has: [{ type: "host", value: PREVIEW_HOST }],
        headers: [{ key: "Content-Security-Policy", value: `frame-ancestors https://${root}` }],
      },
    ];
  },
};

export default nextConfig;
