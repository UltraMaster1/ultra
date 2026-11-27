import type { AppSpec, Section } from "@/lib/spec/schema";
import { isPlaceholder } from "@/lib/spec/schema";
import { RichText } from "@/lib/spec/rich-text";
import { PlaceholderChip } from "./Placeholder";
import { PricingCards } from "./Pricing";
import { HeroArt } from "./HeroArt";
import { PrimaryLink } from "./Button";

type Ctx = { spec: AppSpec; base: string; preview: boolean };

const H2 = ({ children, id }: { children: React.ReactNode; id: string }) => (
  <h2 id={id} className="font-[family-name:var(--app-font-display)] text-2xl font-semibold tracking-tight text-balance md:text-[32px]">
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
          <div className="flex flex-col gap-6">
            <h1 id={id} className="font-[family-name:var(--app-font-display)] text-[32px] font-semibold leading-tight tracking-tight text-balance md:text-5xl">
              {section.headline}
            </h1>
            <p className="max-w-[60ch] text-lg text-[var(--app-muted)] md:text-xl">
              <Fill value={section.subhead} preview={ctx.preview} />
            </p>
            <div>
              <PrimaryLink href={`${ctx.base}/#plans`}>{section.ctaLabel}</PrimaryLink>
            </div>
          </div>
          {ctx.spec.brand.imageryStyle === "abstract" && (
            <div className="hidden md:block">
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
            {section.items.map((item) => (
              <li key={item.title} className="flex flex-col gap-2 rounded-[20px] bg-[var(--app-surface)] p-6">
                <h3 className="text-lg font-semibold">{item.title}</h3>
                <p className="text-[var(--app-muted)]">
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
          <PricingCards plans={ctx.spec.plans} base={ctx.base} preview={ctx.preview} />
        </section>
      );
    case "faq":
      return (
        <section aria-labelledby={id} className="flex flex-col gap-8 py-16">
          <H2 id={id}>{section.title}</H2>
          <div className="divide-y divide-[var(--app-border)] border-y border-[var(--app-border)]">
            {section.items.map((item) => (
              <details key={item.q} className="group py-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <svg viewBox="0 0 16 16" className="size-4 shrink-0 transition-transform duration-[220ms] ease-out group-open:rotate-45" aria-hidden>
                    <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </summary>
                <p className="pb-4 text-[var(--app-muted)]">
                  <Fill value={item.a} preview={ctx.preview} />
                </p>
              </details>
            ))}
          </div>
        </section>
      );
    case "cta":
      return (
        <section aria-labelledby={id} className="my-16 flex flex-col items-start gap-6 rounded-[20px] bg-[var(--app-accent-soft)] p-8 md:p-12">
          <H2 id={id}>{section.headline}</H2>
          <PrimaryLink href={`${ctx.base}/#plans`}>{section.ctaLabel}</PrimaryLink>
        </section>
      );
    case "text":
      return (
        <section aria-labelledby={section.title ? id : undefined} aria-label={section.title ? undefined : "About"} className="max-w-[70ch] py-16 text-lg">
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
