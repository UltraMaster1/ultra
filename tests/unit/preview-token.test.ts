import { describe, expect, it } from "vitest";
import { PREVIEW_MAX_TTL_SECONDS, mintPreviewToken, verifyPreviewToken } from "@/lib/sites/preview-token";

const secret = "s".repeat(40);
const now = 1_900_000_000;

describe("preview tokens", () => {
  it("round-trips to the app it was minted for", async () => {
    const t = await mintPreviewToken("yoga", secret, 3600, now);
    expect(await verifyPreviewToken(t, secret, now + 10)).toBe("yoga");
  });

  it("refuses expired, far-future, forged, swapped and wrong-secret tokens", async () => {
    const t = await mintPreviewToken("yoga", secret, 3600, now);
    expect(await verifyPreviewToken(t, secret, now + 3601)).toBeNull();
    expect(await verifyPreviewToken(t, "x".repeat(40), now)).toBeNull();
    const [, exp, sig] = t.split(".");
    expect(await verifyPreviewToken(`bakery.${exp}.${sig}`, secret, now)).toBeNull();
    expect(await verifyPreviewToken(`yoga.${Number(exp) + 1}.${sig}`, secret, now)).toBeNull();
    expect(await verifyPreviewToken(`yoga.${exp}.${"A".repeat(43)}`, secret, now)).toBeNull();
    const far = `yoga.${now + PREVIEW_MAX_TTL_SECONDS + 100}`;
    expect(await verifyPreviewToken(`${far}.${sig}`, secret, now)).toBeNull();
  });

  it("caps the lifetime and refuses weak secrets and bad slugs", async () => {
    const t = await mintPreviewToken("yoga", secret, 999_999, now);
    expect(Number(t.split(".")[1]) - now).toBe(PREVIEW_MAX_TTL_SECONDS);
    await expect(mintPreviewToken("yoga", "short", 60, now)).rejects.toThrow();
    await expect(mintPreviewToken("Bad Slug", secret, 60, now)).rejects.toThrow();
    expect(await verifyPreviewToken(t, undefined, now)).toBeNull();
    expect(await verifyPreviewToken(t, "short", now)).toBeNull();
    expect(await verifyPreviewToken("junk", secret, now)).toBeNull();
  });
});
