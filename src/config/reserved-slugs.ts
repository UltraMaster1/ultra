// Addresses that can never be a founder's app: Ultra's own hosts, and words used to impersonate
// Ultra, payments, sign-in or big brands. Mirrored in SQL by public.is_reserved_slug()
// (a unit test keeps the two identical).

export const RESERVED_SLUGS = [
  "www", "app", "api", "admin", "studio", "status", "docs", "mail", "help", "support", "blog", "legal", "static",
  "assets", "cdn", "preview", "ultra", "login", "signin", "sign-in", "signup", "account", "accounts", "secure",
  "verify", "billing", "pay", "payments", "auth", "oauth", "security", "official", "team", "root",
] as const;

// Ultra's own name in any spelling, alone or with a common prefix/suffix ("getultra", "ultra-pay").
// "ultrasound-clinic" is fine: only the listed suffixes count.
export const ULTRA_PATTERN =
  "(^|-)(get|my|go|try|use|the)?(ultra|u1tra|ultr4|vltra)(s|app|apps|pay|hq|team|support|help|login|official)?($|-)";
// Words that are never a business name on their own terms and are classic phishing bait.
export const ALWAYS_PATTERN =
  "(^|-)(login|log-in|signin|sign-in|password|passwd|verify|verification|appleid|paypal|stripe)($|-)";
// Ultra or a payment brand glued to a risky word with no hyphen ("ultraverify", "loginultra",
// "paypallogin", "stripebilling").
export const JOINED_PATTERN =
  "(ultra|u1tra|ultr4|vltra)(verify|billing|secure|security|account|accounts|admin|signin|login|support|help|pay|payment|payments|official|reset|wallet|bank|id|refund|recovery)|(verify|billing|secure|security|account|admin|signin|login|support|help|pay|payment|payments|official|reset|wallet|bank|refund)(ultra|u1tra|ultr4|vltra)|paypal|(^|-)stripe";
// A big brand is fine alone ("apple-orchard"); a big brand plus a risky word is not ("apple-support").
export const BIG_BRAND_PATTERN =
  "(^|-)(apple|google|microsoft|amazon|meta|facebook|instagram|whatsapp|chase|wellsfargo|bankofamerica)($|-)";
export const RISKY_WORD_PATTERN =
  "(^|-)(support|help|billing|invoice|payment|payments|pay|secure|security|account|accounts|admin|official|reset|bank|wallet|refund|recovery|id)($|-)";

// Draft previews are addressed as draft-<id> (see lib/drafts); no real app may take that shape.
export const DRAFT_PATTERN = "^draft-";

const reserved = new Set<string>(RESERVED_SLUGS);
const [ultra, always, joined, bigBrand, risky, draft] = [ULTRA_PATTERN, ALWAYS_PATTERN, JOINED_PATTERN, BIG_BRAND_PATTERN, RISKY_WORD_PATTERN, DRAFT_PATTERN].map((p) => new RegExp(p)) as [RegExp, RegExp, RegExp, RegExp, RegExp, RegExp];

export function isReservedSlug(slug: string): boolean {
  return reserved.has(slug) || draft.test(slug) || ultra.test(slug) || always.test(slug) || joined.test(slug) || (bigBrand.test(slug) && risky.test(slug));
}
