import type { Metadata } from "next";
import Link from "next/link";
import { getHotel } from "@/lib/data";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/motion/Reveal";
import { siteCopy } from "@/content/site";

export const metadata: Metadata = { title: "About us", description: "Our story, and what to expect from a stay with us." };

export default async function About() {
  const hotel = await getHotel();
  return (
    <>
      <PageHero kicker="About us" title="Slow down, in a place built for it" intro={`The story behind ${hotel?.name ?? "our cottages"}.`} />
      <div className="mx-auto grid max-w-6xl gap-14 px-4 py-16 sm:px-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6 text-lg leading-relaxed text-ink/90">
          {siteCopy.story.map((p, i) => <Reveal key={i} delay={i * 80}><p>{p}</p></Reveal>)}
        </div>
        <Reveal delay={120}>
          <dl className="glass divide-y divide-white/10 rounded-3xl text-sm">
            {[
              ["Check-in", `From ${hotel?.check_in_time?.slice(0, 5) ?? "14:00"}`],
              ["Check-out", `By ${hotel?.check_out_time?.slice(0, 5) ?? "11:00"}`],
              ["Payment", "Online, at booking"],
              ["Cottages", "Private, each with its own entrance"],
            ].map(([k, v]) => <div key={k} className="flex justify-between gap-4 p-5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
          </dl>
        </Reveal>
      </div>
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal><h2 className="text-4xl font-semibold">What we care about</h2></Reveal>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {siteCopy.values.map((v, i) => (
            <Reveal key={v.title} delay={i * 100}>
              <div className="h-full rounded-3xl border border-line bg-paper p-7">
                <h3 className="text-2xl font-semibold">{v.title}</h3>
                <p className="mt-2 text-muted">{v.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <div className="mt-12 text-center"><Link href="/cottages" className="btn btn-primary !px-8">See the cottages</Link></div>
      </section>
    </>
  );
}
