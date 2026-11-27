import { isReservedSlug } from "@/config/reserved-slugs";

// Pure host routing rules, shared by proxy.ts and tests.
//  - {slug}.APPS_DOMAIN (or {slug}.localhost in development) → that app
//  - preview.APPS_DOMAIN/{slug}/… → the sandboxed builder preview of that app
//  - anything else → the Ultra product itself

export type Route =
  | { kind: "product" }
  | { kind: "app"; slug: string; path: string }
  | { kind: "preview"; slug: string; path: string }
  | { kind: "not-found" };

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export function routeFor(hostHeader: string, pathname: string, appsDomain: string): Route {
  const host = hostHeader.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  const suffix = [appsDomain, "localhost"].find((d) => host.endsWith(`.${d}`));
  if (!suffix) return { kind: "product" };

  const label = host.slice(0, -(suffix.length + 1));
  if (label === "preview") {
    const [, slug = "", ...rest] = pathname.split("/");
    if (!LABEL.test(slug)) return { kind: "not-found" };
    return { kind: "preview", slug, path: `/${rest.join("/")}` };
  }
  if (!LABEL.test(label) || isReservedSlug(label)) return { kind: "not-found" };
  return { kind: "app", slug: label, path: pathname };
}
