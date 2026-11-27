// Links inside a generated app. In the private preview every link keeps the signed path prefix and
// the chosen viewer state (?as=…), so a founder can click around as a member without losing it.

export type Nav = { base: string; query: string };

export function href(nav: Nav, path: string, hash?: string): string {
  return `${nav.base}${path}${nav.query}${hash ? `#${hash}` : ""}`;
}

export function previewQuery(preview: boolean, as: string | string[] | undefined): string {
  return preview && typeof as === "string" && /^[a-z0-9:-]{1,60}$/.test(as) ? `?as=${encodeURIComponent(as)}` : "";
}
