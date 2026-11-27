// Addresses that can never be a founder's app: Ultra's own hosts, and words used to impersonate
// Ultra, payments, sign-in or big brands. Mirrored in SQL by public.is_reserved_slug()
// (a unit test keeps the two identical).

export const RESERVED_SLUGS = [
  "www", "app", "api", "admin", "studio", "status", "docs", "mail", "help", "support", "blog", "legal", "static",
  "assets", "cdn", "preview", "ultra", "login", "signin", "sign-in", "signup", "account", "accounts", "secure",
  "verify", "billing", "pay", "payments", "auth", "oauth", "security", "official", "team", "root",
] as const;

export const BRAND_PATTERN = "(ultra|u1tra|ultr4|vltra)";
export const SENSITIVE_WORD_PATTERN =
  "(^|-)(login|signin|log-in|sign-in|password|passwd|reset|verify|verification|secure|security|billing|invoice|payment|payments|paypal|stripe|bank|wallet|account|support|admin|official|appleid|apple|google|microsoft|amazon|meta|facebook|instagram|whatsapp)($|-)";

const reserved = new Set<string>(RESERVED_SLUGS);
const brand = new RegExp(BRAND_PATTERN);
const sensitive = new RegExp(SENSITIVE_WORD_PATTERN);

export function isReservedSlug(slug: string): boolean {
  return reserved.has(slug) || brand.test(slug) || sensitive.test(slug);
}
