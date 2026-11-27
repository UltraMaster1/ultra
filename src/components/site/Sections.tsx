import type { AppSpec, Section } from "@/lib/spec/schema";
import { isPlaceholder } from "@/lib/spec/schema";
import { RichText } from "@/lib/spec/rich-text";
import { PlaceholderChip } from "./Placeholder";
import { PricingCards } from "./Pricing";
import { HeroArt } from "./HeroArt";
import { PrimaryLink } from "./Button";
import { href, type Nav } from "./nav";
import type { Viewer } from "./viewer";

type Ctx = { spec: AppSpec; nav: Nav; viewer: Viewer; preview: boolean };

const H2 = ({ children, id }: { children: React.ReactNode; id: string }) => (
  <h2 id={id} dir="auto" className="font-[family-name:var(--app-font-display)] text-2xl font-semibold tracking-tight text-balance md:text-[32px]">
    {children}
  </h2>
);

function Fill({ value, preview }: { value: string | { placeholder: true; hint: string }; preview: boolean }) {
  return isPlaceholder(value) ? <PlaceholderChip value={value} preview={preview} /> : <>{value}</>;
}

function SectionView({ section, index, ctx }: { section: Section; index: number; ctx: Ctx }) {
  const id = `s${index}`;
  switch (section.type) {
    case "hero":
      return (
        <section aria-labelledby={id} className="grid items-center gap-12 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
          <div className="flex min-w-0 flex-col gap-6">
            <h1 id={id} dir="auto" className="font-[family-name:var(--app-font-display)] text-[32px] font-semibold leading-tight tracking-tight text-balance md:text-5xl">
              {section.headline}
            </h1>
            <p dir="auto" className="max-w-[60ch] text-base text-[var(--app-muted)] md:text-xl">
              <Fill value={section.subhead} preview={ctx.preview} />
            </p>
            <div>
              <PrimaryLink href={href(ctx.nav, "/", "plans")}>{section.ctaLabel}</PrimaryLink>
            </div>
          </div>
          {ctx.spec.brand.imageryStyle === "abstract" && (
            <div className="hidden min-w-0 md:block">
              <HeroArt />
            </div>
          )}
        </section>
      );
    case "features":
      return (
        <section aria-labelledby={id} className="flex flex-col gap-8 py-16">
          <H2 id={id}>{section.title}</H2>
          <ul className="grid gap-4 md:grid-cols-3">
            {section.items.map((item, j) => (
              <li key={j} className="flex min-w-0 flex-col gap-2 rounded-[20px] bg-[var(--app-surface)] p-6">
                <h3 dir="auto" className="text-xl font-semibold">
                  {item.title}
                </h3>
                <p dir="auto" className="text-[var(--app-muted)]">
                  <Fill value={item.body} preview={ctx.preview} />
                </p>
              </li>
            ))}
          </ul>
        </section>
      );
    case "pricing":
      return (
        <section id="plans" aria-labelledby={id} className="flex scroll-mt-24 flex-col gap-8 py-16">
          <H2 id={id}>{section.title}</H2>
          <PricingCards plans={ctx.spec.plans} nav={ctx.nav} viewer={ctx.viewer} preview={ctx.preview} />
        </section>
      );
    case "faq":
      return (
        <section aria-labelledby={id} className="flex flex-col gap-8 py-16">
          <H2 id={id}>{section.title}</H2>
          <div className="divide-y divide-[var(--app-border)] border-y border-[var(--app-border)]">
            {section.items.map((item, j) => (
              <details key={j} className="group py-2">
                <summary dir="auto" className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">{item.q}</span>
                  <svg viewBox="0 0 16 16" className="size-4 shrink-0 transition-transform duration-[220ms] ease-out group-open:rotate-45" aria-hidden>
                    <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </summary>
                <p dir="auto" className="pb-4 text-[var(--app-muted)]">
                  <Fill value={item.a} preview={ctx.preview} />
                </p>
              </details>
            ))}
          </div>
        </section>
      );
    case "cta":
      return (
        <section aria-labelledby={id} className="py-16">
          <div className="flex flex-col items-start gap-6 rounded-[20px] bg-[var(--app-accent-soft)] p-8 md:p-12">
            <H2 id={id}>{section.headline}</H2>
            <PrimaryLink href={href(ctx.nav, "/", "plans")}>{section.ctaLabel}</PrimaryLink>
          </div>
        </section>
      );
    case "text":
      return (
        <section aria-labelledby={section.title ? id : undefined} aria-label={section.title ? undefined : "About"} className="max-w-[70ch] py-16 text-base leading-relaxed md:text-xl">
          {section.title && <H2 id={id}>{section.title}</H2>}
          <RichText source={section.body} />
        </section>
      );
  }
}

export function Sections(ctx: Ctx) {
  const hasPricing = ctx.spec.sections.some((s) => s.type === "pricing");
  return (
    <>
      {ctx.spec.sections.map((s, i) => (
        <SectionView key={i} section={s} index={i} ctx={ctx} />
      ))}
      {!hasPricing && <SectionView section={{ type: "pricing", title: "Plans" }} index={99} ctx={ctx} />}
    </>
  );
}
