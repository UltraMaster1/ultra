import { describe, expect, it } from "vitest";
import { appIcon } from "@/lib/sites/context";

describe("app icon", () => {
  const svg = (name: string, hex = "#2f7d6d") => decodeURIComponent(appIcon(name, hex).slice("data:image/svg+xml,".length));
  it("uses the first letter on the accent colour", () => {
    expect(svg("morning movement")).toContain(">M</text>");
    expect(svg("x")).toContain('fill="#2f7d6d"');
  });
  it("escapes characters that could break out of the SVG", () => {
    expect(svg("<script>")).toContain(">&lt;</text>");
    expect(svg('"quoted')).toContain(">&quot;</text>");
    expect(svg("x", "red\" onload=\"alert(1)")).toContain('fill="#1d1d1f"');
  });
  it("handles emoji and empty names", () => {
    expect(svg("🧘 Yoga")).toContain(">🧘</text>");
    expect(svg("   ")).toContain(">•</text>");
  });
});
