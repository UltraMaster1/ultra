import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichText, parseInline, safeHttpsUrl } from "@/lib/spec/rich-text";

const html = (s: string) => renderToStaticMarkup(<RichText source={s} />);

describe("rich text", () => {
  it("renders paragraphs, lists, bold, italic and https links", () => {
    const out = html("Hello **bold** and *it*.\n\n- one\n- two\n\nSee [docs](https://example.com/a).");
    expect(out).toContain("<strong>bold</strong>");
    expect(out).toContain("<em>it</em>");
    expect(out).toMatch(/<li dir="auto">one<\/li>/);
    expect(out).toMatch(/<a href="https:\/\/example.com\/a" rel="nofollow noopener noreferrer ugc" target="_blank"/);
  });

  it("never produces markup from the text itself", () => {
    const out = html('<script>alert(1)</script> <img src=x onerror=alert(1)> "quotes"');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;");
  });

  it("drops non-https links to plain text", () => {
    for (const href of ["javascript:alert(1)", "http://x.com", "data:text/html,hi", "//evil.com", "https://user:pw@x.com"]) {
      const out = html(`[click](${href})`);
      expect(out, href).not.toContain("<a");
      expect(out).toContain("click");
    }
  });

  it("parses inline parts", () => {
    expect(parseInline("a **b** c")).toEqual([
      { kind: "text", value: "a " },
      { kind: "strong", children: [{ kind: "text", value: "b" }] },
      { kind: "text", value: " c" },
    ]);
    expect(safeHttpsUrl("https://ok.com")).toBe("https://ok.com/");
  });

  it("nests emphasis inside bold and links", () => {
    expect(html("**bold *both* bold**")).toContain("<strong>bold <em>both</em> bold</strong>");
    expect(html("[**big** link](https://x.com)")).toContain("<strong>big</strong> link</a>");
  });

  it("honours backslash escapes", () => {
    const out = html("2 \\* 3 = 6 and \\[not a link](https://x.com)");
    expect(out).not.toContain("<em>");
    expect(out).not.toContain("<a");
    expect(out).toContain("2 * 3 = 6 and [not a link](https://x.com)");
  });

  it("keeps balanced parentheses in URLs", () => {
    expect(html("[wiki](https://en.wikipedia.org/wiki/Yoga_(exercise)) after")).toContain('href="https://en.wikipedia.org/wiki/Yoga_(exercise)"');
  });

  it("leaves unmatched markers as text", () => {
    expect(html("a * b ** c [d")).toContain("a * b ** c [d");
  });

  it("stays fast and safe on pathological input (falls back to plain text)", () => {
    for (const input of ["[".repeat(100_000), "*".repeat(100_000), "**a".repeat(33_000), "[a](".repeat(25_000), "[".repeat(5000) + "x" + "](https://a.com)".repeat(5000)]) {
      const t = performance.now();
      const out = parseInline(input);
      expect(performance.now() - t, input.slice(0, 8)).toBeLessThan(250);
      expect(out.length).toBeGreaterThan(0);
    }
  });

  it("caps nesting depth", () => {
    const deep = "[".repeat(20) + "x" + "](https://a.com)".repeat(20);
    expect(() => renderToStaticMarkup(<RichText source={deep} />)).not.toThrow();
  });
});
