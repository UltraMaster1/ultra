import { expect, test, type Page } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3301);
const app = (slug: string, path = "/") => `http://${slug}.localhost:${PORT}${path}`;
const preview = (path: string) => `http://preview.localhost:${PORT}${path}`;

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
  await page.goto(preview("/demo-draft"));
  await expect(page.getByText("Preview of your draft. Only you can see this.")).toBeVisible();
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
  await expect(page.getByText("Members only")).toHaveCount(3);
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
  await page.goto(preview("/demo/members/welcome?as=member"));
  await expect(page.getByText("needs only a mat")).toBeVisible();

  await page.goto(preview("/demo/members/four-week-plan?as=member:monthly"));
  await expect(page.getByText("This is part of a different plan.")).toBeVisible();
  await expect(page.locator("#main")).toContainText("Join Yearly");

  await page.goto(preview("/demo/members?as=lapsed"));
  await expect(page.getByText("Your membership has ended.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Rejoin" })).toBeVisible();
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
