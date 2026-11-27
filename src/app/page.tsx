import { Logo } from "@/components/Logo";
import { BRAND } from "@/config/brand";

// M1 placeholder. The real home page is built in M2 against the shared brand files.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-24">
      <Logo size={40} />
      <h1 className="text-[32px] leading-tight font-semibold tracking-tight text-balance md:text-5xl">{BRAND.description}</h1>
      <p className="text-muted-foreground">Coming soon.</p>
    </main>
  );
}
