import { expect, test, type Page } from "@playwright/test";
import { mintPreviewToken } from "../../src/lib/sites/preview-token";
import { TEST_PREVIEW_SECRET } from "../support/secrets";

const PORT = Number(process.env.E2E_PORT ?? 3301);
const app = (slug: string, path = "/") => `http://${slug}.localhost:${PORT}${path}`;
/** A signed preview URL, the way the builder will mint them: "/<slug>/rest" → "/<token>/rest". */
const preview = async (path: string) => {
  const [, slug = "", ...rest] = path.split("/");
  const token = await mintPreviewToken(slug, TEST_PREVIEW_SECRET, 600);
  return `http://preview.localhost:${PORT}/${token}${rest.length ? `/${rest.join("/")}` : ""}`;
};

/** Node can't resolve *.localhost (browsers can), so API requests go to localhost with a Host header. */
const get = (request: import("@playwright/test").APIRequestContext, host: string, path = "/", headers: Record<string, string> = {}) =>
  request.get(`http://localhost:${PORT}${path}`, { headers: { Host: `${host}.localhost:${PORT}`, ...headers } });

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("a published app renders its spec, with one h1, plans and no invented claims", async ({ page }) => {
  const res = await page.goto(app("demo"));
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle("Morning Movement");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("Twenty minutes of yoga before your day starts.");
  await expect(page.locator("#plans")).toContainText("$12");
  await expect(page.locator("#plans")).toContainText("$99");
  await expect(page.locator("[data-placeholder]")).toHaveCount(0);
  const text = (await page.locator("body").innerText()).toLowerCase();
  for (const claim of ["testimonial", "trusted by", "members love", "5 stars", "rated"]) expect(text).not.toContain(claim);
  await noHorizontalScroll(page);
});

test("drafts are invisible to the public but shown in the preview with placeholder chips", async ({ page, request }) => {
  expect((await get(request, "demo-draft")).status()).toBe(404);
  await page.goto(await preview("/demo-draft"));
  await expect(page.getByText("Private preview of your draft. This link expires soon.")).toBeVisible();
  await expect(page.locator("[data-placeholder]")).toHaveCount(2);
  await expect(page.getByText("Set your yearly price")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("unknown apps and pages are real 404s; the internal tree is unreachable", async ({ request }) => {
  for (const [host, path] of [["nope", "/"], ["demo", "/members/nope"], ["demo", "/join/nope"], ["admin", "/"]] as const) {
    expect((await get(request, host, path)).status(), `${host}${path}`).toBe(404);
  }
  expect((await request.get(`http://localhost:${PORT}/sites/demo`)).status()).toBe(404);
});

test("visitors see members content locked, and the gated text never reaches the page", async ({ page }) => {
  await page.goto(app("demo", "/members"));
  await expect(page.getByText("Members only")).toHaveCount(2);
  await expect(page.getByText("Yearly only")).toHaveCount(1);
  await page.goto(app("demo", "/members/welcome"));
  await expect(page.getByText("This is for members.")).toBeVisible();
  expect(await page.content()).not.toContain("needs only a mat");
  await noHorizontalScroll(page);
});

test("a forged preview flag on a public address changes nothing", async ({ request }) => {
  const res = await get(request, "demo", "/members/welcome?as=member", { "x-ultra-preview": "1" });
  expect(res.status()).toBe(200);
  expect(await res.text()).not.toContain("needs only a mat");
});

test("the preview shows each member state exactly", async ({ page }) => {
  await page.goto(await preview("/demo/members/welcome?as=member"));
  await expect(page.getByText("needs only a mat")).toBeVisible();

  await page.goto(await preview("/demo/members/four-week-plan?as=member:monthly"));
  await expect(page.getByText("This is part of a different plan.")).toBeVisible();
  await expect(page.locator("#main")).toContainText("Switch to Yearly");

  await page.goto(await preview("/demo/members?as=lapsed"));
  await expect(page.getByText("Your membership has ended.")).toBeVisible();
  await expect(page.locator("#main").getByRole("link", { name: "Rejoin" })).toBeVisible();
});

test("join says plainly that payments aren't on yet, rather than faking a checkout", async ({ page }) => {
  await page.goto(app("demo", "/join/yearly"));
  await expect(page.getByRole("heading", { name: "Join Yearly" })).toBeVisible();
  await expect(page.getByText("Payments aren’t switched on yet")).toBeVisible();
  await expect(page.locator("form, input")).toHaveCount(0);
});

test("keyboard: skip link works and FAQ answers open with Enter", async ({ page }) => {
  await page.goto(app("demo"));
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  const summary = page.locator("summary").first();
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("details").first()).toHaveAttribute("open", "");
});

test("every interactive target is at least 44px tall", async ({ page }) => {
  await page.goto(app("demo"));
  const small = await page.$$eval("a, button, summary", (els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null && !e.classList.contains("sr-only"))
      .filter((e) => e.getBoundingClientRect().height < 44)
      .map((e) => (e as HTMLElement).innerText || e.outerHTML.slice(0, 60)),
  );
  expect(small).toEqual([]);
});

test("a missing app shows a designed 404 page with a real 404 status", async ({ page }) => {
  const res = await page.goto(app("nope"));
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Made with Ultra" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
});

test("the preview refuses missing, forged, expired and swapped tokens", async ({ request }) => {
  const hostHeader = { Host: `preview.localhost:${PORT}` };
  const good = await mintPreviewToken("demo", TEST_PREVIEW_SECRET, 600);
  const [, exp, sig] = good.split(".");
  const expired = await mintPreviewToken("demo", TEST_PREVIEW_SECRET, 600, Math.floor(Date.now() / 1000) - 3600);
  for (const path of [
    "/demo/members/welcome?as=member",
    `/demo.${exp}.${"A".repeat(43)}/members/welcome?as=member`,
    `/demo-draft.${exp}.${sig}/`,
    `/${expired}/members/welcome?as=member`,
  ]) {
    const res = await request.get(`http://localhost:${PORT}${path}`, { headers: hostHeader });
    expect(res.status(), path).toBe(404);
    expect(await res.text()).not.toContain("needs only a mat");
  }
  const ok = await request.get(`http://localhost:${PORT}/${good}/members/welcome?as=member`, { headers: hostHeader });
  expect(ok.status()).toBe(200);
  expect(ok.headers()["x-robots-tag"]).toContain("noindex");
});

test("every app response carries a strict, nonce-based content security policy", async ({ request }) => {
  const res = await get(request, "demo", "/");
  const csp = res.headers()["content-security-policy"] ?? "";
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  for (const d of ["object-src 'none'", "base-uri 'none'", "form-action 'self'", "default-src 'self'"]) expect(csp).toContain(d);
  const html = await res.text();
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  expect(html).toContain(`nonce="${nonce}"`);
});
