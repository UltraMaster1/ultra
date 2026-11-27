import { isReservedSlug } from "@/config/reserved-slugs";

// Pure host routing rules, shared by proxy.ts and tests.
//  - {slug}.APPS_DOMAIN → that app ({slug}.localhost only when allowLocalhost, i.e. dev and tests)
//  - preview.APPS_DOMAIN/{signed token}/… → the private builder preview (proxy.ts verifies the token)
//  - the bare APPS_DOMAIN → nothing (tenants share it)
//  - anything else → the Ultra product itself

export type Route =
  | { kind: "product" }
  | { kind: "app"; slug: string; path: string }
  | { kind: "preview"; token: string; path: string }
  | { kind: "not-found" };

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const TOKEN = /^[a-z0-9-]{1,40}\.\d{10}\.[A-Za-z0-9_-]{43}$/;

export function routeFor(hostHeader: string, pathname: string, appsDomain: string, allowLocalhost = false): Route {
  const raw = hostHeader.toLowerCase().replace(/:\d+$/, "");
  // The shared apps domain itself belongs to no one: never serve Ultra (or anything) there (D6).
  if (raw === appsDomain || raw === `${appsDomain}.`) return { kind: "not-found" };
  const domains = allowLocalhost ? [appsDomain, "localhost"] : [appsDomain];
  const suffix = domains.find((d) => raw.endsWith(`.${d}`) || raw.endsWith(`.${d}.`));
  if (!suffix) return { kind: "product" };
  // A trailing-dot host is a different origin for cookies and headers: refuse it rather than guess.
  if (raw.endsWith(".")) return { kind: "not-found" };

  const label = raw.slice(0, -(suffix.length + 1));
  if (label === "preview") {
    const [, token = "", ...rest] = pathname.split("/");
    if (!TOKEN.test(token)) return { kind: "not-found" };
    return { kind: "preview", token, path: `/${rest.join("/")}` };
  }
  if (!LABEL.test(label) || isReservedSlug(label)) return { kind: "not-found" };
  return { kind: "app", slug: label, path: pathname };
}
