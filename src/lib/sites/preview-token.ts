// Signed, expiring preview links. The builder (for the signed-in owner) mints a token; the preview
// host serves an app only for a valid token, and only that token's app. Web Crypto, so it runs
// anywhere proxy.ts runs. The token travels in the URL path because the preview is cookieless.

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const PREVIEW_MAX_TTL_SECONDS = 2 * 60 * 60;

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sign(secret: string, slug: string, exp: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(`ultra-preview:${slug}:${exp}`)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function mintPreviewToken(slug: string, secret: string, ttlSeconds = 3600, now = Math.floor(Date.now() / 1000)): Promise<string> {
  if (!SLUG.test(slug)) throw new Error("bad slug");
  if (secret.length < 32) throw new Error("preview secret too short");
  const exp = now + Math.min(ttlSeconds, PREVIEW_MAX_TTL_SECONDS);
  return `${slug}.${exp}.${await sign(secret, slug, exp)}`;
}

/** Returns the app slug the token grants, or null for anything malformed, expired or forged. */
export async function verifyPreviewToken(token: string, secret: string | undefined, now = Math.floor(Date.now() / 1000)): Promise<string | null> {
  if (!secret || secret.length < 32) return null;
  const m = /^([a-z0-9-]{1,40})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m) return null;
  const [, slug = "", expRaw = "", sig = ""] = m;
  const exp = Number(expRaw);
  if (!SLUG.test(slug) || exp <= now || exp - now > PREVIEW_MAX_TTL_SECONDS) return null;
  return safeEqual(sig, await sign(secret, slug, exp)) ? slug : null;
}
