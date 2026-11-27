import { expect, test } from "@playwright/test";

test("home page renders the brand, with security headers and our own icon", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  const h = res!.headers();
  expect(h["referrer-policy"]).toBe("no-referrer");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-powered-by"]).toBeUndefined();

  await expect(page.getByRole("heading", { level: 1 })).toContainText("taking payments");
  const icon = page.locator('link[rel="icon"]');
  await expect(icon.first()).toHaveAttribute("href", /icon\.svg/);
  await expect(page.locator('link[rel="icon"][href*="favicon.ico"]')).toHaveCount(0);
});

test("headline uses the brand display font and nothing overflows the screen", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const font = await page.getByRole("heading", { level: 1 }).evaluate((el) => getComputedStyle(el).fontFamily);
  expect(font).toContain("Outfit");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});

test("email hook refuses unsigned and forged requests", async ({ request }) => {
  const unsigned = await request.post("/api/auth/email-hook", { data: {} });
  expect(unsigned.status()).toBe(401);
  const forged = await request.post("/api/auth/email-hook", {
    data: {},
    headers: { "webhook-id": "m", "webhook-timestamp": String(Math.floor(Date.now() / 1000)), "webhook-signature": `v1,${"A".repeat(43)}=` },
  });
  expect(forged.status()).toBe(401);
});

test("body text uses the brand text font", async ({ page }) => {
  await page.goto("/");
  const font = await page.locator("body").evaluate((el) => getComputedStyle(el).fontFamily);
  expect(font).toContain("Figtree");
});

test("Tailwind utilities are generated (muted text uses the token colour)", async ({ page }) => {
  await page.goto("/");
  const color = await page.getByText("Coming soon.").evaluate((el) => getComputedStyle(el).color);
  // --muted-foreground: #66666b light / #98989d dark. Unstyled text would be the body colour.
  expect(["rgb(102, 102, 107)", "rgb(152, 152, 157)"]).toContain(color);
});

test("the builder preview host may be framed only by the root domain; everything else never", async ({ request }) => {
  const normal = await request.get("/");
  expect(normal.headers()["x-frame-options"]).toBe("DENY");
  expect(normal.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  const { mintPreviewToken } = await import("../../src/lib/sites/preview-token");
  const { TEST_PREVIEW_SECRET } = await import("../support/secrets");
  const token = await mintPreviewToken("demo", TEST_PREVIEW_SECRET, 600);
  const preview = await request.get(`/${token}`, { headers: { Host: "preview.ultraapps.com" } });
  expect(preview.status()).toBe(200);
  expect(preview.headers()["x-frame-options"]).toBeUndefined();
  expect(preview.headers()["content-security-policy"]).toContain("frame-ancestors https://getultra.com");
});

test("design details: theme colour, font preloads, type scale and logo proportions", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute("content", /#(ffffff|000000)/);
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(2);
  const h1 = await page.getByRole("heading", { level: 1 }).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(h1).toBe(info.project.name === "phone" ? 32 : 48);
  const ratio = await page.locator("main svg").first().evaluate((svg) => {
    const word = svg.nextElementSibling as HTMLElement;
    return parseFloat(getComputedStyle(word).fontSize) / svg.getBoundingClientRect().height;
  });
  expect(ratio).toBeGreaterThan(0.6);
  expect(ratio).toBeLessThan(0.85);
});

test("only the real preview host loses frame protection; look-alike preview hosts keep it", async ({ request }) => {
  for (const host of ["preview.getultra.com", "preview.evil.com", "preview.ultraapps.com.evil.com"]) {
    const res = await request.get("/", { headers: { Host: host } });
    expect(res.headers()["x-frame-options"], host).toBe("DENY");
  }
});
