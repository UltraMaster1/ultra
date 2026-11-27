import { describe, expect, it } from "vitest";
import { buildAuthEmails, type AuthEmailPayload } from "@/lib/auth-emails";

const ctx = { supabaseUrl: "https://abc.supabase.co", rootDomain: "getultra.com", appsDomain: "ultraapps.com", brandName: "Ultra" };
const base = (over: Partial<AuthEmailPayload["email_data"]> = {}, user: AuthEmailPayload["user"] = { email: "a@x.test" }): AuthEmailPayload => ({
  user,
  email_data: { token: "123456", token_hash: "h1", redirect_to: "https://getultra.com/app", email_action_type: "magiclink", ...over },
});

describe("auth emails", () => {
  it("links to Supabase verify with the token, type and an allowed redirect", () => {
    const [e] = buildAuthEmails(base(), ctx);
    const url = new URL(e!.text.match(/https:\/\/\S+/)![0]);
    expect(url.origin + url.pathname).toBe("https://abc.supabase.co/auth/v1/verify");
    expect(url.searchParams.get("token")).toBe("h1");
    expect(url.searchParams.get("type")).toBe("magiclink");
    expect(url.searchParams.get("redirect_to")).toBe("https://getultra.com/app");
    expect(e!.subject).toBe("Your Ultra sign-in link");
  });

  it("replaces a foreign or preview redirect with the dashboard", () => {
    for (const bad of ["https://evil.com", "https://preview.ultraapps.com/x", "http://getultra.com/app"]) {
      const [e] = buildAuthEmails(base({ redirect_to: bad }), ctx);
      expect(new URL(e!.text.match(/https:\/\/\S+/)![0]).searchParams.get("redirect_to"), bad).toBe("https://getultra.com/app");
    }
  });

  it("secure email change sends one link to each address, with Supabase's documented hash pairing", () => {
    const emails = buildAuthEmails(
      base({ email_action_type: "email_change", token_hash: "for-new", token_hash_new: "for-current" }, { email: "old@x.test", new_email: "new@x.test" }),
      ctx,
    );
    expect(emails.map((e) => [e.to, new URL(e.text.match(/https:\/\/\S+/)![0]).searchParams.get("token")])).toEqual([
      ["new@x.test", "for-new"],
      ["old@x.test", "for-current"],
    ]);
  });

  it("every action type produces exactly the emails it should", () => {
    const types = ["signup", "magiclink", "recovery", "invite", "email_change", "reauthentication"] as const;
    for (const t of types) {
      const emails = buildAuthEmails(base({ email_action_type: t, token_hash_new: "n" }, { email: "a@x.test", new_email: "b@x.test" }), ctx);
      expect(emails.length, t).toBe(t === "email_change" ? 2 : 1);
      expect(emails.every((e) => e.subject.includes("Ultra")), t).toBe(true);
    }
  });

  it("reauthentication sends the one-time code and no link", () => {
    const [e] = buildAuthEmails(base({ email_action_type: "reauthentication" }), ctx);
    expect(e!.text).toContain("123456");
    expect(e!.text).not.toMatch(/https:\/\//);
  });

  it("never puts user-controlled text other than the URL into the email", () => {
    const [e] = buildAuthEmails(base({ redirect_to: "https://getultra.com/app?x=%0d%0aBcc:evil@x" }), ctx);
    expect(e!.text).not.toMatch(/\r\nBcc:/);
    expect(e!.to).toBe("a@x.test");
  });
});
