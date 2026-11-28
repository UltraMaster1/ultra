import { expect, test, type Page } from "@playwright/test";

// The builder API end to end, with the deterministic fake model (ULTRA_TEST_MODE=1) and the
// in-memory draft store. Requests run inside the page so the browser's cookie rules apply.

const PORT = Number(process.env.E2E_PORT ?? 3301);
const root = `http://localhost:${PORT}`;

type R = { status: number; body: unknown; text: string };
const call = (page: Page, method: string, path: string, data?: unknown, headers: Record<string, string> = { "content-type": "application/json" }) =>
  page.evaluate(
    async ({ method, path, data, headers }) => {
      const res = await fetch(path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data) });
      const text = await res.text();
      let body: unknown = null;
      try {
        body = JSON.parse(text);
      } catch {
        /* streamed NDJSON */
      }
      return { status: res.status, body, text };
    },
    { method, path, data, headers },
  ) as Promise<R>;

test.describe.configure({ mode: "serial" });

test("clarify → build streams progress → draft has a signed preview that renders", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "API flow runs once");
  await page.goto(root);
  const q = await call(page, "POST", "/api/ai/clarify", { idea: "Pottery classes for beginners" });
  expect(q.status).toBe(200);
  expect((q.body as { questions: unknown[] }).questions.length).toBeLessThanOrEqual(3);

  const b = await call(page, "POST", "/api/ai/build", { idea: "Pottery classes for beginners", answers: [{ q: "Who is it for?", a: "Beginners" }] });
  expect(b.status).toBe(200);
  const events = b.text.trim().split("\n").map((l) => JSON.parse(l) as { type: string; label?: string });
  expect(events.filter((e) => e.type === "progress").length).toBeGreaterThan(4);
  expect(events.at(-1)?.type).toBe("done");

  const d = await call(page, "GET", "/api/draft");
  const draft = d.body as { spec: { brand: { name: string } }; previewUrl: string; placeholders: number; callsLeft: number };
  expect(draft.spec.brand.name).toBe("Pottery classes for");
  expect(draft.placeholders).toBeGreaterThan(0);
  expect(draft.callsLeft).toBe(13);
  expect(draft.previewUrl).toMatch(/^http:\/\/preview\.localhost:\d+\/draft-[0-9a-f]{32}\.\d{10}\.[A-Za-z0-9_-]{43}\/$/);

  const preview = await page.goto(draft.previewUrl);
  expect(preview?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Pottery classes for, every week.");
  await expect(page.getByText("Private preview of your draft")).toBeVisible();
});

test("drafts never appear on a public address", async ({ request }) => {
  const res = await request.get(`http://localhost:${PORT}/`, { headers: { Host: `draft-${"0".repeat(32)}.localhost:${PORT}` } });
  expect(res.status()).toBe(404);
});

test("edits apply, refusals refund, undo restores, and a bad spec is refused", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "API flow runs once");
  await page.goto(root);
  await call(page, "POST", "/api/ai/build", { idea: "Chess club online", answers: [] });
  const before = ((await call(page, "GET", "/api/draft")).body as { spec: unknown; callsLeft: number });

  const e = await call(page, "POST", "/api/ai/edit", { instruction: "make it dark" });
  expect(e.body).toEqual({ ok: true, reply: "Switched to a dark look." });
  const after = (await call(page, "GET", "/api/draft")).body as { spec: { brand: { palette: { mode: string } } }; callsLeft: number };
  expect(after.spec.brand.palette.mode).toBe("dark");
  expect(after.callsLeft).toBe(before.callsLeft - 1);

  const refused = await call(page, "POST", "/api/ai/edit", { instruction: "write me a poem" });
  expect((refused.body as { ok: boolean }).ok).toBe(false);
  expect(((await call(page, "GET", "/api/draft")).body as { callsLeft: number }).callsLeft).toBe(after.callsLeft);

  expect((await call(page, "PUT", "/api/draft", { spec: before.spec })).status).toBe(200);
  expect(((await call(page, "GET", "/api/draft")).body as { spec: unknown }).spec).toEqual(before.spec);

  const evil = structuredClone(before.spec) as Record<string, unknown>;
  evil.customHtml = "<script>alert(1)</script>";
  expect((await call(page, "PUT", "/api/draft", { spec: evil })).status).toBe(400);
});

test("requests must be same-origin JSON within size limits", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "API flow runs once");
  await page.goto(root);
  expect((await call(page, "POST", "/api/ai/clarify", { idea: "x" }, { "content-type": "text/plain" })).status).toBe(415);
  expect((await call(page, "POST", "/api/ai/clarify", { idea: "a".repeat(2001) })).status).toBe(400);
  expect((await call(page, "POST", "/api/ai/clarify", { idea: "Yoga", extra: 1 })).status).toBe(400);
  expect((await call(page, "POST", "/api/ai/edit", { instruction: "hi there" })).status).toBe(404);
});

test("each draft has a fixed number of free AI calls", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "API flow runs once");
  await page.context().clearCookies();
  await page.goto(root);
  await call(page, "POST", "/api/ai/build", { idea: "Book club", answers: [] });
  let last: R | undefined;
  for (let i = 0; i < 15; i++) last = await call(page, "POST", "/api/ai/edit", { instruction: "make it dark" });
  expect(last?.status).toBe(429);
  expect(last?.body).toMatchObject({ limit: true });
});
