import Link from "next/link";
import { ArrowRight, Flame, KeyRound, Sparkles } from "lucide-react";
import { getCottages, getHotel } from "@/lib/data";
import { CottageCard } from "@/components/CottageCard";
import { HomeStage } from "@/components/HomeStage";
import { Reveal } from "@/components/motion/Reveal";
import { experiences, faqGroups, siteCopy } from "@/content/site";

export const revalidate = 60;

const ICONS = [KeyRound, Sparkles, Flame];

export default async function Home() {
  const [hotel, cottages] = await Promise.all([getHotel(), getCottages()]);
  const featured = cottages.slice(0, 3);
  const location = [hotel?.city, hotel?.state].filter(Boolean).join(", ");

  return (
    <>
      <HomeStage location={location || undefined} />

      <section id="cottages" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-10 sm:px-6">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.25em] text-clay">Stay</p>
            <h2 className="mt-2 text-4xl font-semibold sm:text-5xl">Choose your cottage</h2>
          </div>
          <Link href="/cottages" className="group inline-flex min-h-11 items-center gap-2 font-semibold text-clay">
            View all {cottages.length ? cottages.length : ""} cottages <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        </Reveal>
        {featured.length ? (
          <div className="mt-10 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((c, i) => <Reveal key={c.id} delay={i * 120}><CottageCard c={c} /></Reveal>)}
          </div>
        ) : (
          <p className="mt-10 rounded-3xl border border-line bg-paper p-8 text-muted">Cottages will appear here soon. Call us to book in the meantime.</p>
        )}
      </section>

      <section className="mx-auto mt-28 max-w-6xl px-4 sm:px-6">
        <Reveal><h2 className="max-w-2xl text-4xl font-semibold sm:text-5xl">Why guests come back</h2></Reveal>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {siteCopy.values.map((v, i) => {
            const Icon = ICONS[i];
            return (
              <Reveal key={v.title} delay={i * 120}>
                <div className="glass h-full rounded-3xl p-7">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-clay/15 text-clay"><Icon size={24} aria-hidden /></span>
                  <h3 className="mt-5 text-2xl font-semibold">{v.title}</h3>
                  <p className="mt-2 text-muted">{v.text}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-6xl px-4 sm:px-6">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-4xl font-semibold sm:text-5xl">Things to do</h2>
          <Link href="/experiences" className="group inline-flex min-h-11 items-center gap-2 font-semibold text-clay">All experiences <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden /></Link>
        </Reveal>
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {experiences.slice(0, 3).map((e, i) => (
            <Reveal key={e.title} delay={i * 100}>
              <div className="h-full rounded-3xl border border-line bg-paper p-7">
                <p className="text-xs font-semibold uppercase tracking-widest text-clay">{e.tag}</p>
                <h3 className="mt-3 text-2xl font-semibold">{e.title}</h3>
                <p className="mt-2 text-muted">{e.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-3xl px-4 sm:px-6">
        <Reveal><h2 className="text-4xl font-semibold sm:text-5xl">Good to know</h2></Reveal>
        <Reveal delay={100}>
          <div className="mt-8 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-paper">
            {faqGroups[0].items.slice(0, 3).map(([q, a]) => (
              <details key={q} className="group p-6">
                <summary className="flex min-h-11 items-center justify-between gap-4 text-lg font-semibold">{q}<span aria-hidden className="text-clay transition-transform group-open:rotate-45">+</span></summary>
                <p className="pb-1 pt-2 text-muted">{a}</p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-sm"><Link href="/faq" className="font-semibold text-clay underline underline-offset-4">Read all questions</Link></p>
        </Reveal>
      </section>

      <section className="relative mx-auto mt-28 max-w-6xl overflow-hidden px-4 sm:px-6">
        <Reveal>
          <div className="grain relative overflow-hidden rounded-[2rem] border border-line px-6 py-16 text-center sm:py-24"
            style={{ background: "radial-gradient(70% 90% at 50% 120%, rgb(var(--c-glow) / var(--glow-a)), transparent 70%), var(--c-surface)" }}>
            <h2 className="mx-auto max-w-2xl text-4xl font-semibold sm:text-6xl">Your cottage is waiting</h2>
            <p className="mx-auto mt-4 max-w-md text-lg text-muted">Pick your dates, see what is free and book in a few minutes.</p>
            <Link href="/cottages" className="btn btn-primary mt-8 !px-8">Check availability</Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
