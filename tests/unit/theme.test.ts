import { describe, expect, it } from "vitest";
import { contrast, derivePalette, themeVars } from "@/lib/spec/theme";

describe("theme", () => {
  it("computes WCAG contrast correctly", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it("always yields AA accents and button labels, whatever colour the founder picks", () => {
    const picks = ["#ffff00", "#00ff00", "#ffffff", "#000000", "#2f7d6d", "#ff69b4", "#0000ff", "#808080", "#f5f5f7"];
    for (const accent of picks) {
      for (const mode of ["light", "dark"] as const) {
        const p = derivePalette(accent, mode);
        expect(contrast(p.accent, p.background), `${accent} ${mode} accent`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accentForeground, p.accent), `${accent} ${mode} label`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.muted, p.background), `${accent} ${mode} muted`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("leaves a colour alone when it already passes", () => {
    expect(derivePalette("#2f7d6d", "light").accent).toBe("#2f7d6d");
  });

  it("emits only hex colours and fixed font stacks", () => {
    const vars = themeVars("#2f7d6d", "light", "editorial");
    for (const [k, v] of Object.entries(vars)) {
      if (k.startsWith("--app-font")) expect(v).not.toMatch(/[;{}<>]/);
      else if (k !== "colorScheme") expect(v, k).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("auto mode follows the visitor with light-dark() of two AA palettes", () => {
    const v = themeVars("#2563eb", "auto", "modern");
    expect(v["--app-bg"]).toMatch(/^light-dark\(#[0-9a-f]{6}, #[0-9a-f]{6}\)$/i);
    expect(v.colorScheme).toBe("light dark");
  });

  it("turns near-grey accents into a deliberate monochrome look", () => {
    for (const mode of ["light", "dark"] as const) {
      const p = derivePalette("#808080", mode);
      expect(p.accent).toBe(p.foreground);
      expect(contrast(p.accentForeground, p.accent)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps text readable on every derived surface, for many accents", () => {
    for (const accent of ["#ff0000", "#ffff00", "#00ffff", "#0000ff", "#ff00ff", "#00ff00", "#111111", "#fafafa", "#8b5cf6", "#f97316"]) {
      for (const mode of ["light", "dark"] as const) {
        const p = derivePalette(accent, mode);
        expect(contrast(p.accentForeground, p.accent), `${accent} ${mode}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.foreground, p.accentSoft), `${accent} ${mode} soft`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.muted, p.surface), `${accent} ${mode} muted`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
