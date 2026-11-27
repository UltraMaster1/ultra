import type { AppSpec } from "@/lib/spec/schema";

// Finds claims in an app's words that Ultra must never invent: customer counts, ratings,
// testimonials, press mentions, superlatives and prices outside the plans. Publishing is blocked
// until the founder edits or confirms each one (they may only keep claims they can back up).

export type Claim = { path: string; text: string; kind: ClaimKind };
type ClaimKind = "count" | "rating" | "testimonial" | "press" | "superlative" | "price";

const RULES: [ClaimKind, RegExp][] = [
  ["count", /\b\d[\d,.]*\s*(k|m)?\+?\s*(happy\s+)?(members|customers|users|clients|students|subscribers|people|businesses|studios|companies|downloads|reviews|followers|families|patients)\b/i],
  ["rating", /(\b\d(\.\d)?\s*(\/|out of)\s*(5|10)\b)|\brated\b|\b\d(\.\d)?\s*stars?\b|[★⭐]/i],
  ["testimonial", /["“][^"”]{3,}["”]\s*[—–-]\s*\S/],
  ["testimonial", /\b(what (our )?(members|customers|clients) say|testimonials?|reviews from)\b/i],
  ["press", /\b(as seen (in|on)|featured (in|on)|trusted by|backed by|endorsed by|award[- ]winning)\b/i],
  ["superlative", /(#\s?1\b|\bnumber one\b|\bbest[- ]selling\b|\bworld[- ]class\b|\bleading\b|\bguaranteed?\b|\bclinically\b|\bproven\b)/i],
  ["price", /([$€£]\s?\d)|(\b\d+(\.\d{2})?\s?(usd|dollars|eur|gbp)\b)|\bnormally\b|\bwas\s+[$€£]|\b\d+\s?%\s*(off|discount|cheaper|savings?)\b/i],
];

function walk(value: unknown, path: string, out: { path: string; text: string }[]) {
  if (typeof value === "string") out.push({ path, text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${path}.${i}`, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      // Structured prices live in plans[].price and are set by the founder; colours and ids aren't words.
      if (k === "price" || k === "palette" || k === "id" || k === "requiredPlanIds" || k === "video") continue;
      walk(v, path ? `${path}.${k}` : k, out);
    }
  }
}

/**
 * The words a visitor actually reads: formatting markers, link syntax and escapes removed,
 * invisible format characters (zero-width spaces and joiners) turned into spaces, and
 * compatibility forms folded (full-width digits become 0–9), so "**10,000**", "[10,000](…)"
 * and "10,000\u200bmembers" are judged like "10,000 members".
 */
export function readableText(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, " ")
    .replace(/\[([^\]]*)\]\([^)\s]*\)?/g, "$1")
    .replace(/\\([*[\]()\\])/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ");
}

export function detectClaims(spec: AppSpec): Claim[] {
  const texts: { path: string; text: string }[] = [];
  walk(spec, "", texts);
  const found: Claim[] = [];
  for (const t of texts) {
    for (const [kind, re] of RULES) {
      if (re.test(readableText(t.text))) {
        found.push({ path: t.path, text: t.text, kind });
        break;
      }
    }
  }
  return found;
}
