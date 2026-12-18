import { Reveal } from "./motion/Reveal";

export function PageHero({ kicker, title, intro }: { kicker: string; title: string; intro?: string }) {
  return (
    <div className="relative overflow-hidden border-b border-line">
      <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(60% 120% at 80% -20%, rgb(var(--c-glow) / calc(var(--glow-a) - .1)), transparent 70%), radial-gradient(50% 100% at 0% 100%, rgb(63 107 68 / .25), transparent 70%)" }} />
      <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <Reveal>
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-clay">{kicker}</p>
          <h1 className="mt-3 max-w-3xl text-balance text-5xl font-semibold sm:text-6xl">{title}</h1>
          {intro && <p className="mt-5 max-w-2xl text-lg text-muted">{intro}</p>}
        </Reveal>
      </div>
    </div>
  );
}
