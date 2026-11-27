import "server-only";
import { cookies } from "next/headers";
import { draftStore, type Draft } from "./store";

// The draft cookie: 32 random bytes, HttpOnly, Secure, __Host- (no Domain, path /), so it is bound to
// getultra.com and never sent to the apps domain. Only its SHA-256 is stored.

export const DRAFT_COOKIE = "__Host-ultra-draft";
const WEEK = 7 * 24 * 60 * 60;

async function sha256(v: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return Buffer.from(d).toString("hex");
}

export async function currentDraft(): Promise<Draft | null> {
  const v = (await cookies()).get(DRAFT_COOKIE)?.value;
  if (!v || !/^[A-Za-z0-9_-]{43}$/.test(v)) return null;
  return draftStore().byCookie(await sha256(v));
}

/** The visitor's draft, created (with a fresh cookie) if they don't have a live one. */
export async function currentOrNewDraft(): Promise<Draft> {
  const existing = await currentDraft();
  if (existing) return existing;
  const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const draft = await draftStore().create(await sha256(secret));
  (await cookies()).set(DRAFT_COOKIE, secret, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: WEEK });
  return draft;
}
