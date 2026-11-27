import type { Model, ModelRequest } from "./model";
import { BUILD_SYSTEM, CLARIFY_SYSTEM, EDIT_SYSTEM, REPAIR_SYSTEM } from "./prompts";

// A deterministic stand-in for the model, used only with ULTRA_TEST_MODE=1 (refused on deploys).
// It streams realistic output in small chunks so the builder's progress UI is exercised, and a
// description containing "[[broken]]" yields one invalid section to exercise repair.

const founder = (prompt: string) => /<founder>\n([\s\S]*?)\n<\/founder>/.exec(prompt)?.[1] ?? "";

function buildLines(idea: string): string[] {
  const words = idea.replace(/\[\[broken\]\]/g, "").trim().split(/\s+/).slice(0, 3).join(" ");
  const name = (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, 60) || "Studio";
  const lines: unknown[] = [
    { brand: { name, tagline: "A members-only place to learn and practise.", lang: "en", tone: "friendly", palette: { accent: "#2f7d6d", mode: "auto" }, typePairing: "modern", imageryStyle: "abstract" } },
    { section: { type: "hero", headline: `${name}, every week.`, subhead: { placeholder: true, hint: "Say what members get, in one sentence" }, ctaLabel: "See plans" } },
    { section: { type: "features", title: "What you get", items: [{ title: "New sessions weekly", body: "Fresh material every week." }, { title: "The full library", body: "Everything so far, sorted by topic." }] } },
    { section: { type: "pricing", title: "Choose a plan" } },
    { section: { type: "faq", title: "Questions", items: [{ q: "Can I cancel any time?", a: "Yes. You keep access until the end of the period you paid for." }] } },
    { section: { type: "cta", headline: "Start this week.", ctaLabel: "Join" } },
    { plans: [{ id: "monthly", name: "Monthly", price: { placeholder: true, hint: "Set your monthly price" }, currency: "usd", interval: "month", features: ["Everything"] }] },
    { content: [{ id: "welcome", title: "Start here", kind: "post", requiredPlanIds: [] }] },
  ];
  const out = lines.map((l) => JSON.stringify(l));
  if (idea.includes("[[broken]]")) out.splice(2, 0, JSON.stringify({ section: { type: "features", title: "Broken", items: [] } }));
  return out;
}

function editReply(prompt: string): string {
  const ask = founder(prompt).toLowerCase();
  const spec = JSON.parse(/Current app:\n(.*)\n/.exec(prompt)?.[1] ?? "{}");
  if (ask.includes("dark")) {
    return JSON.stringify({ reply: "Switched to a dark look.", ops: [{ op: "set_brand", brand: { ...spec.brand, palette: { ...spec.brand.palette, mode: "dark" } } }] });
  }
  const m = /headline to (.+)$/.exec(founder(prompt));
  if (m) {
    return JSON.stringify({ reply: "Changed the headline.", ops: [{ op: "replace_section", index: 0, section: { ...spec.sections[0], headline: m[1]!.slice(0, 90) } }] });
  }
  if (ask.includes("invalid")) return JSON.stringify({ reply: "Removed it.", ops: [{ op: "remove_section", index: 0 }] });
  return JSON.stringify({ reply: "I can only change this website. Try asking for a different headline or colour.", ops: [] });
}

export function fakeModel(delayMs = 15): Model {
  return {
    async *stream(req: ModelRequest) {
      let text: string;
      if (req.system === BUILD_SYSTEM) text = buildLines(founder(req.prompt)).join("\n");
      else if (req.system === CLARIFY_SYSTEM) {
        text = JSON.stringify({ questions: [{ q: "Who is it for?", options: ["Beginners", "Experienced", "Everyone"] }, { q: "How will members pay?", options: ["Monthly", "Yearly", "Both"] }] });
      } else if (req.system === EDIT_SYSTEM) text = editReply(req.prompt);
      else if (req.system === REPAIR_SYSTEM) text = JSON.stringify({ section: { type: "features", title: "Repaired", items: [{ title: "Fixed", body: "Now valid." }] } });
      else text = "{}";
      for (let i = 0; i < text.length; i += 120) {
        if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
        yield text.slice(i, i + 120);
      }
      return { inputTokens: Math.ceil(req.prompt.length / 4), outputTokens: Math.ceil(text.length / 4) };
    },
  };
}
