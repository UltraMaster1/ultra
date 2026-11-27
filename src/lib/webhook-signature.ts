import { createHmac, timingSafeEqual } from "node:crypto";
import { isReservedSlug } from "@/config/reserved-slugs";

// Standard Webhooks verification (used by Supabase Auth hooks).
// Secret format: "v1,whsec_<base64>". Signature header: space-separated "v1,<base64>" entries.
const TOLERANCE_SECONDS = 5 * 60;

export type VerifyInput = {
  secret: string;
  id: string | null;
  timestamp: string | null;
  signatureHeader: string | null;
  body: string;
  nowSeconds?: number;
};

export function verifyStandardWebhook(input: VerifyInput): boolean {
  const { secret, id, timestamp, signatureHeader, body } = input;
  if (!id || !timestamp || !signatureHeader) return false;
  if (!/^\d{1,12}$/.test(timestamp)) return false;

  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > TOLERANCE_SECONDS) return false;

  const raw = secret.replace(/^v1,/, "").replace(/^whsec_/, "");
  const key = Buffer.from(raw, "base64");
  if (key.length === 0) return false;

  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();

  return signatureHeader.split(" ").some((entry) => {
    const [version, sig] = entry.split(",");
    // An HMAC-SHA256 in base64 is exactly 43 characters plus one "=" — anything else is junk.
    if (version !== "v1" || !sig || !/^[A-Za-z0-9+/]{43}=$/.test(sig)) return false;
    const given = Buffer.from(sig, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/**
 * Only send people back to our own hosts: the root domain, or a generated app's subdomain.
 * When `appSlug` is given, only that app's subdomain is allowed (an email for app A can't land on app B).
 */
export function isAllowedRedirect(url: string, rootDomain: string, appsDomain: string, appSlug?: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return false;
  const host = parsed.hostname.toLowerCase();
  if (host === rootDomain) return appSlug === undefined;
  if (!host.endsWith(`.${appsDomain}`)) return false;
  const label = host.slice(0, -(appsDomain.length + 1));
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) || isReservedSlug(label)) return false;
  return appSlug === undefined || label === appSlug;
}
