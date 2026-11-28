import { NextResponse, type NextRequest } from "next/server";
import { routeFor } from "@/lib/sites/host";
import { lookupSite, pathExists } from "@/lib/sites/registry";
import { verifyPreviewToken } from "@/lib/sites/preview-token";

// Routes each request by host. The internal /sites tree is only reachable through this rewrite:
// requested directly on the product host it is a 404, and the preview flag can't be forged
// because it is always set here, never taken from the client.

const PREVIEW_HEADER = "x-ultra-preview";
const BASE_HEADER = "x-ultra-base";
const INTERNAL = [PREVIEW_HEADER, BASE_HEADER, "x-nonce", "content-security-policy"];

/** A strict per-request policy: scripts only with this request's nonce, nothing else loaded. */
function contentSecurityPolicy(nonce: string, framedBy: string | null): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    // App colours are CSS variables in style attributes; attributes can't run code.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    // Only the builder may frame its own preview; nothing else is ever framed.
    `frame-ancestors ${framedBy ?? "'none'"}`,
    "upgrade-insecure-requests",
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const appsDomain = (process.env.APPS_DOMAIN ?? "ultraapps.com").toLowerCase();
  // *.localhost hosts are for development and the test suite only, never production traffic.
  const allowLocalhost = process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCALHOST_APPS === "1";
  const route = routeFor(request.headers.get("host") ?? "", request.nextUrl.pathname, appsDomain, allowLocalhost);
  const headers = new Headers(request.headers);
  for (const h of INTERNAL) headers.delete(h);
  const nonce = btoa(crypto.randomUUID());
  const root = (process.env.ROOT_DOMAIN ?? "getultra.com").toLowerCase();
  // The preview is framed only by the builder on ROOT_DOMAIN (and the local builder in dev/tests).
  const framer = `https://${root}${allowLocalhost ? " http://localhost:*" : ""}`;
  const csp = contentSecurityPolicy(nonce, route.kind === "preview" ? framer : null);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", csp);

  if (route.kind === "product") {
    if (request.nextUrl.pathname === "/sites" || request.nextUrl.pathname.startsWith("/sites/")) {
      return notFound();
    }
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("content-security-policy", csp);
    return res;
  }
  if (route.kind === "not-found") return notFound();

  // The preview serves only the one app its signed, unexpired token names.
  const slug = route.kind === "preview" ? await verifyPreviewToken(route.token, process.env.PREVIEW_SIGNING_SECRET) : route.slug;
  if (!slug) return notFound();

  // Unknown app, unpublished app on a public address, or a page the app doesn't have: a real 404,
  // decided here because a streamed page can't change its status code later.
  const site = await lookupSite(slug);
  if (!site || (route.kind === "app" && site.status !== "published") || !pathExists(site.spec, route.path)) {
    return notFound();
  }

  headers.set(PREVIEW_HEADER, route.kind === "preview" ? "1" : "0");
  headers.set(BASE_HEADER, route.kind === "preview" ? `/${route.token}` : "");
  const url = request.nextUrl.clone();
  url.pathname = `/sites/${slug}${route.path === "/" ? "" : route.path}`;
  const res = NextResponse.rewrite(url, { request: { headers } });
  res.headers.set("content-security-policy", csp);
  if (route.kind === "preview") res.headers.set("x-robots-tag", "noindex, nofollow");
  return res;
}

// A complete, self-contained page (no app data, no scripts), so a missing address is a real 404
// that still looks designed. Colours follow the visitor's light/dark setting.
const NOT_FOUND_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Nothing here</title><style>:root{color-scheme:light dark;--bg:#fff;--fg:#1d1d1f;--muted:#66666b;--link:#0066cc}@media (prefers-color-scheme:dark){:root{--bg:#000;--fg:#f5f5f7;--muted:#98989d;--link:#2997ff}}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;text-align:center}main{padding:24px;max-width:28rem}h1{font-size:32px;line-height:1.2;margin:0 0 8px;letter-spacing:-.01em}p{margin:0 0 16px;color:var(--muted)}a{display:inline-flex;min-height:44px;align-items:center;color:var(--link)}</style></head><body><main><h1>Nothing here</h1><p>This address doesn’t lead to a page, or the app isn’t live yet. Check the link and try again.</p><a href="https://getultra.com">Made with Ultra</a></main></body></html>`;

function notFound() {
  return new NextResponse(NOT_FOUND_HTML, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

export const config = {
  // Everything except Next's own assets and the shared static files.
  matcher: ["/((?!_next/static|_next/image|fonts/|icon\\.svg|apple-icon\\.png|favicon\\.ico).*)"],
};
