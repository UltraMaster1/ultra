import type { ReactNode } from "react";

// Renders the spec's constrained markdown as React elements. No HTML string is ever produced or
// injected: React escapes all text, and only https links survive (rel="nofollow noopener ugc").
// Supports **bold**, *italic* (nestable), [text](https://…) with balanced parentheses in the URL,
// and backslash escapes (\* \[ \] \\). Anything unmatched stays literal text.

export type Inline =
  | { kind: "text"; value: string }
  | { kind: "strong" | "em"; children: Inline[] }
  | { kind: "link"; children: Inline[]; href: string };

export function safeHttpsUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

// Pathological input ("[[[[…", "*a*a*a…" with no closers) would make the scans below quadratic and
// the nesting unbounded. Every scan step spends from a per-call budget proportional to the input,
// and nesting is capped; past either limit the text renders literally. Normal prose never gets near.
class TooComplex extends Error {}
type Budget = { left: number; depth: number };
const MAX_DEPTH = 6;
const spend = (b: Budget) => {
  if (--b.left < 0) throw new TooComplex();
};

/** Index of the next unescaped `marker` at or after `from`, or -1. */
function findClosing(s: string, marker: string, from: number, b: Budget): number {
  for (let i = from; i < s.length; i++) {
    spend(b);
    if (s[i] === "\\") {
      i++;
      continue;
    }
    if (s.startsWith(marker, i)) {
      // A single * must not be the start of **.
      if (marker === "*" && s[i + 1] === "*") {
        i++;
        continue;
      }
      return i;
    }
  }
  return -1;
}

/** End of a link URL starting at `from` (just after "("), honouring balanced parentheses. */
function urlEnd(s: string, from: number, b: Budget): number {
  let depth = 0;
  for (let i = from; i < s.length; i++) {
    spend(b);
    const c = s[i];
    if (c === " " || c === "\n") return -1;
    if (c === "(") depth++;
    else if (c === ")") {
      if (depth === 0) return i;
      depth--;
    }
  }
  return -1;
}

export function parseInline(s: string): Inline[] {
  const budget: Budget = { left: 32 * s.length + 1024, depth: 0 };
  try {
    return parseWith(s, budget);
  } catch (e) {
    if (e instanceof TooComplex) return [{ kind: "text", value: s }];
    throw e;
  }
}

function parseWith(s: string, b: Budget): Inline[] {
  if (++b.depth > MAX_DEPTH) throw new TooComplex();
  const out: Inline[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push({ kind: "text", value: buf });
    buf = "";
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === "\\" && i + 1 < s.length && "*[]()\\".includes(s[i + 1]!)) {
      buf += s[++i];
      continue;
    }
    if (s.startsWith("**", i)) {
      const end = findClosing(s, "**", i + 2, b);
      if (end > i + 2) {
        flush();
        out.push({ kind: "strong", children: parseWith(s.slice(i + 2, end), b) });
        i = end + 1;
        continue;
      }
    } else if (c === "*") {
      const end = findClosing(s, "*", i + 1, b);
      if (end > i + 1) {
        flush();
        out.push({ kind: "em", children: parseWith(s.slice(i + 1, end), b) });
        i = end;
        continue;
      }
    } else if (c === "[") {
      const close = findClosing(s, "]", i + 1, b);
      if (close > i + 1 && s[close + 1] === "(") {
        const end = urlEnd(s, close + 2, b);
        if (end > close + 2) {
          const href = safeHttpsUrl(s.slice(close + 2, end));
          const children = parseWith(s.slice(i + 1, close), b);
          flush();
          // An unsafe URL keeps the link text and drops the link.
          if (href) out.push({ kind: "link", children, href });
          else out.push(...children);
          i = end;
          continue;
        }
      }
    }
    buf += c;
  }
  flush();
  b.depth--;
  return out;
}

function render(nodes: Inline[], key: string): ReactNode[] {
  return nodes.map((n, i) => {
    const k = `${key}-${i}`;
    switch (n.kind) {
      case "strong":
        return <strong key={k}>{render(n.children, k)}</strong>;
      case "em":
        return <em key={k}>{render(n.children, k)}</em>;
      case "link":
        return (
          <a key={k} href={n.href} rel="nofollow noopener noreferrer ugc" target="_blank" className="underline underline-offset-4 text-[var(--app-accent)]">
            {render(n.children, k)}
          </a>
        );
      default:
        return n.value;
    }
  });
}

export function RichText({ source }: { source: string }) {
  const blocks = source.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => l.startsWith("- "))) {
          return (
            <ul key={i} className="my-4 list-disc space-y-2 ps-6 first:mt-0 last:mb-0">
              {lines.map((l, j) => (
                <li key={j} dir="auto">
                  {render(parseInline(l.slice(2)), `${i}-${j}`)}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} dir="auto" className="my-4 first:mt-0 last:mb-0">
            {lines.flatMap((l, j) => (j === 0 ? render(parseInline(l), `${i}-${j}`) : [<br key={`br-${i}-${j}`} />, ...render(parseInline(l), `${i}-${j}`)]))}
          </p>
        );
      })}
    </>
  );
}
