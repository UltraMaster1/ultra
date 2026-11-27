import type { ReactNode } from "react";

// Renders the spec's constrained markdown as React elements. No HTML string is ever produced or
// injected: React escapes all text, and only https links survive (rel="nofollow noopener ugc").

type Inline = { kind: "text" | "strong" | "em"; value: string } | { kind: "link"; value: string; href: string };

const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function safeHttpsUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of line.matchAll(INLINE)) {
    if (m.index > last) out.push({ kind: "text", value: line.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: "strong", value: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "em", value: m[2] });
    else if (m[3] !== undefined && m[4] !== undefined) {
      const href = safeHttpsUrl(m[4]);
      out.push(href ? { kind: "link", value: m[3], href } : { kind: "text", value: m[3] });
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ kind: "text", value: line.slice(last) });
  return out;
}

function renderInline(line: string, key: string): ReactNode[] {
  return parseInline(line).map((p, i) => {
    const k = `${key}-${i}`;
    switch (p.kind) {
      case "strong":
        return <strong key={k}>{p.value}</strong>;
      case "em":
        return <em key={k}>{p.value}</em>;
      case "link":
        return (
          <a key={k} href={p.href} rel="nofollow noopener noreferrer ugc" target="_blank" className="underline underline-offset-4 text-[var(--app-accent)]">
            {p.value}
          </a>
        );
      default:
        return <span key={k}>{p.value}</span>;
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
            <ul key={i} className="my-4 list-disc space-y-2 pl-6">
              {lines.map((l, j) => (
                <li key={j}>{renderInline(l.slice(2), `${i}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="my-4">
            {lines.flatMap((l, j) => (j === 0 ? renderInline(l, `${i}-${j}`) : [<br key={`br-${i}-${j}`} />, ...renderInline(l, `${i}-${j}`)]))}
          </p>
        );
      })}
    </>
  );
}
