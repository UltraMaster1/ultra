import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichText, parseInline, safeHttpsUrl } from "@/lib/spec/rich-text";

const html = (s: string) => renderToStaticMarkup(<RichText source={s} />);

describe("rich text", () => {
  it("renders paragraphs, lists, bold, italic and https links", () => {
    const out = html("Hello **bold** and *it*.\n\n- one\n- two\n\nSee [docs](https://example.com/a).");
    expect(out).toContain("<strong>bold</strong>");
    expect(out).toContain("<em>it</em>");
    expect(out).toMatch(/<li><span>one<\/span><\/li>/);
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
      { kind: "strong", value: "b" },
      { kind: "text", value: " c" },
    ]);
    expect(safeHttpsUrl("https://ok.com")).toBe("https://ok.com/");
  });
});
