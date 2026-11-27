// Derives a generated app's colours from one accent. Contrast is computed, never assumed:
// links and button labels always meet WCAG AA (4.5:1) in both light and dark.

type Rgb = [number, number, number];

const hexToRgb = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = ([r, g, b]: Rgb) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(hexToRgb(a)), luminance(hexToRgb(b))].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Moves `hex` toward `toward` in small steps until it reaches `min` contrast against `against`. */
function adjust(hex: string, against: string, toward: Rgb, min: number): string {
  const start = hexToRgb(hex);
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const candidate = rgbToHex(mix(start, toward, t));
    if (contrast(candidate, against) >= min) return candidate;
  }
  return rgbToHex(toward);
}

export type Palette = {
  background: string;
  foreground: string;
  muted: string;
  surface: string;
  border: string;
  accent: string;
  accentForeground: string;
  accentSoft: string;
};

const LIGHT = { background: "#ffffff", foreground: "#1d1d1f", muted: "#66666b", surface: "#f5f5f7", border: "#d2d2d7" };
const DARK = { background: "#000000", foreground: "#f5f5f7", muted: "#98989d", surface: "#1c1c1e", border: "#38383a" };

/** Chroma (0–1): how far a colour is from grey. Below ~0.12 an accent reads as "disabled grey". */
function chroma(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255) as Rgb;
  return Math.max(r, g, b) - Math.min(r, g, b);
}

export function derivePalette(accentHex: string, mode: "light" | "dark"): Palette {
  const base = mode === "light" ? LIGHT : DARK;
  // Black, white and greys become a deliberate monochrome look (ink buttons), not a muddy grey.
  if (chroma(accentHex) < 0.12) {
    return { ...base, accent: base.foreground, accentForeground: base.background, accentSoft: base.surface };
  }
  // Light: darken until the accent reads as text on white (so white reads on it too).
  // Dark: lighten until it reads on black (so black reads on it too).
  const accent = mode === "light" ? adjust(accentHex, base.background, [0, 0, 0], 4.5) : adjust(accentHex, base.background, [255, 255, 255], 4.5);
  const accentForeground = base.background;
  const accentSoft = rgbToHex(mix(hexToRgb(base.background), hexToRgb(accent), mode === "light" ? 0.1 : 0.22));
  return { ...base, accent, accentForeground, accentSoft };
}

const FONT_STACKS = {
  modern: { display: "var(--brand-font-display)", body: "var(--brand-font-sans)" },
  editorial: { display: 'ui-serif, "Iowan Old Style", Georgia, "Times New Roman", serif', body: "var(--brand-font-sans)" },
  friendly: { display: 'ui-rounded, "SF Pro Rounded", var(--brand-font-display)', body: "var(--brand-font-sans)" },
  technical: { display: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', body: "var(--brand-font-sans)" },
} as const;

const KEYS: [keyof Palette, string][] = [
  ["background", "--app-bg"],
  ["foreground", "--app-fg"],
  ["muted", "--app-muted"],
  ["surface", "--app-surface"],
  ["border", "--app-border"],
  ["accent", "--app-accent"],
  ["accentForeground", "--app-accent-fg"],
  ["accentSoft", "--app-accent-soft"],
];

/**
 * CSS custom properties for a generated app. Values are validated hex, light-dark() pairs of
 * validated hex, or fixed font stacks: never user text. "auto" follows the visitor's setting.
 */
export function themeVars(accentHex: string, mode: "light" | "dark" | "auto", pairing: keyof typeof FONT_STACKS): Record<string, string> {
  const f = FONT_STACKS[pairing];
  const light = derivePalette(accentHex, "light");
  const dark = derivePalette(accentHex, "dark");
  const vars: Record<string, string> = { "--app-font-display": f.display, "--app-font-body": f.body };
  for (const [k, css] of KEYS) {
    vars[css] = mode === "auto" ? `light-dark(${light[k]}, ${dark[k]})` : (mode === "light" ? light : dark)[k];
  }
  vars.colorScheme = mode === "auto" ? "light dark" : mode;
  return vars;
}
