import { NextResponse, type NextRequest } from "next/server";
import { routeFor } from "@/lib/sites/host";
import { lookupSite, pathExists } from "@/lib/sites/registry";

// Routes each request by host. The internal /sites tree is only reachable through this rewrite:
// requested directly on the product host it is a 404, and the preview flag can't be forged
// because it is always set here, never taken from the client.

const PREVIEW_HEADER = "x-ultra-preview";

export async function proxy(request: NextRequest) {
  const appsDomain = (process.env.APPS_DOMAIN ?? "ultraapps.com").toLowerCase();
  const route = routeFor(request.headers.get("host") ?? "", request.nextUrl.pathname, appsDomain);
  const headers = new Headers(request.headers);
  headers.delete(PREVIEW_HEADER);

  if (route.kind === "product") {
    if (request.nextUrl.pathname === "/sites" || request.nextUrl.pathname.startsWith("/sites/")) {
      return notFound();
    }
    return NextResponse.next({ request: { headers } });
  }
  if (route.kind === "not-found") return notFound();

  // Unknown app, unpublished app on a public address, or a page the app doesn't have: a real 404,
  // decided here because a streamed page can't change its status code later.
  const site = await lookupSite(route.slug);
  if (!site || (route.kind === "app" && site.status !== "published") || !pathExists(site.spec, route.path)) {
    return notFound();
  }

  headers.set(PREVIEW_HEADER, route.kind === "preview" ? "1" : "0");
  const url = request.nextUrl.clone();
  url.pathname = `/sites/${route.slug}${route.path === "/" ? "" : route.path}`;
  return NextResponse.rewrite(url, { request: { headers } });
}

function notFound() {
  return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

export const config = {
  // Everything except Next's own assets and the shared static files.
  matcher: ["/((?!_next/static|_next/image|fonts/|icon\\.svg|apple-icon\\.png|favicon\\.ico).*)"],
};
