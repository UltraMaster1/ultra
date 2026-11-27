import { expect, test, type Page } from "@playwright/test";
import { mintPreviewToken } from "../../src/lib/sites/preview-token";
import { TEST_PREVIEW_SECRET } from "../support/secrets";

// The template under stress: the edge-case fixtures (src/lib/spec/fixtures.ts) at both widths.
// Every page must keep its layout, heading order, unique ids, 44 px targets and AA contrast.

const PORT = Number(process.env.E2E_PORT ?? 3301);
const app = (slug: string, path = "/") => `http://${slug}.localhost:${PORT}${path}`;

const PAGES: [string, string][] = [
  ["fx-long", "/"],
  ["fx-long", "/members"],
  ["fx-long", "/members/item-0"],
  ["fx-long", "/join/a"],
  ["fx-min", "/"],
  ["fx-min", "/members"],
  ["fx-auto", "/"],
  ["fx-auto", "/members/intro"],
  ["fx-rtl", "/"],
  ["fx-rtl", "/members"],
];

async function audit(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth) problems.push(`horizontal scroll ${document.documentElement.scrollWidth}px`);

    const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")];
    if (document.querySelectorAll("h1").length !== 1) problems.push(`${document.querySelectorAll("h1").length} h1`);
    if (headings[0]?.tagName !== "H1") problems.push(`first heading is ${headings[0]?.tagName}`);
    let last = 0;
    for (const h of headings) {
      const lvl = Number(h.tagName[1]);
      if (lvl > last + 1) problems.push(`heading jumps h${last}→h${lvl}`);
      last = lvl;
    }

    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupes.length) problems.push(`duplicate ids ${[...new Set(dupes)].join(",")}`);

    // WCAG 2.2 target size; links inside running text are exempt.
    for (const el of document.querySelectorAll<HTMLElement>("a,button,summary")) {
      if (el.closest("p,li > p") && el.tagName === "A" && el.closest("p")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(el).position === "absolute") continue;
      if (r.height < 44 && r.width < 44) problems.push(`small target "${el.textContent?.trim().slice(0, 20)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      else if (r.height < 43.5) problems.push(`short target "${el.textContent?.trim().slice(0, 20)}" ${Math.round(r.height)}px`);
    }

    // AA contrast for every text node against its nearest opaque background.
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r = 0, g = 0, b = 0]: number[]) =>
      [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const bgOf = (el: Element | null): number[] => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor);
        if (c.length === 3 || (c.length === 4 && c[3]! >= 0.99)) return c.slice(0, 3);
      }
      return [255, 255, 255];
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || seen.has(el) || !n.textContent?.trim() || el.closest("[aria-hidden=true],.sr-only,svg")) continue;
      seen.add(el);
      const s = getComputedStyle(el);
      if (s.visibility === "hidden" || s.display === "none" || el.getClientRects().length === 0) continue;
      const a = lum(rgb(s.color)), b = lum(bgOf(el));
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) problems.push(`contrast ${ratio.toFixed(2)} "${n.textContent.trim().slice(0, 20)}"`);
    }
    return problems;
  });
}

for (const [slug, path] of PAGES) {
  test(`${slug}${path} holds up`, async ({ page }) => {
    const res = await page.goto(app(slug, path));
    expect(res?.status()).toBe(200);
    expect(await audit(page)).toEqual([]);
  });
}

test("auto mode follows the visitor's colour scheme, and both stay AA", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(app("fx-auto"));
  const light = await page.locator("main").evaluate((e) => getComputedStyle(e.parentElement!).backgroundColor);
  expect(await audit(page)).toEqual([]);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload(); // measure the settled page, not buttons mid-transition
  const dark = await page.locator("main").evaluate((e) => getComputedStyle(e.parentElement!).backgroundColor);
  expect(dark).not.toBe(light);
  expect(await audit(page)).toEqual([]);
});

test("right-to-left copy reads right to left", async ({ page }) => {
  await page.goto(app("fx-rtl"));
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const dir = await page.locator("nav").evaluate((e) => getComputedStyle(e).direction);
  expect(dir).toBe("rtl");
  await page.goto(app("fx-min"));
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("the preview keeps the viewer state on every link, and the header fits who is looking", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "the header Join button is desktop-only");
  const token = await mintPreviewToken("demo", TEST_PREVIEW_SECRET, 600);
  const nav = page.getByRole("navigation", { name: "Main" });
  await page.goto(`http://preview.localhost:${PORT}/${token}/?as=member`);
  await expect(nav.getByRole("link", { name: /^(Join|Rejoin)$/ })).toHaveCount(0);
  for (const href of await page.locator("main a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
    expect(href, href).toContain("?as=member");
  }
  await expect(page.getByRole("link", { name: "Switch to Yearly" })).toBeVisible();
  await page.goto(`http://preview.localhost:${PORT}/${token}/?as=lapsed`);
  await expect(nav.getByRole("link", { name: "Rejoin" })).toBeVisible();
  await page.goto(`http://preview.localhost:${PORT}/${token}/`);
  await expect(nav.getByRole("link", { name: "Join" })).toBeVisible();
});
