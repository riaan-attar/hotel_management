import type { Metadata } from "next";
import Link from "next/link";
import { Compass, Flame, Footprints, Moon, Soup, Sunrise } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/motion/Reveal";
import { TiltCard } from "@/components/motion/TiltCard";
import { experiences, gettingHere } from "@/content/site";

export const metadata: Metadata = { title: "Experiences", description: "Things to do at the property and nearby." };
const ICONS = [Footprints, Flame, Soup, Moon, Compass, Sunrise];

export default function Experiences() {
  return (
    <>
      <PageHero kicker="Experiences" title="Fill the days, or leave them empty" intro="A few ideas for your stay. Ask us when you book and we will help arrange them." />
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {experiences.map((e, i) => {
            const Icon = ICONS[i % ICONS.length];
            return (
              <Reveal key={e.title} delay={(i % 3) * 100}>
                <TiltCard>
                  <div className="glass h-full rounded-3xl p-7">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-clay/15 text-clay"><Icon size={24} aria-hidden /></span>
                    <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-clay">{e.tag}</p>
                    <h2 className="mt-1 text-2xl font-semibold">{e.title}</h2>
                    <p className="mt-2 text-muted">{e.text}</p>
                  </div>
                </TiltCard>
              </Reveal>
            );
          })}
        </div>

        <section className="mt-24" aria-labelledby="getting-here">
          <Reveal><h2 id="getting-here" className="text-4xl font-semibold">Getting here</h2></Reveal>
          <ul className="mt-6 max-w-2xl space-y-4 text-lg text-ink/90">
            {gettingHere.map((g) => <Reveal as="li" key={g}><span className="text-clay">•</span> {g}</Reveal>)}
          </ul>
          <Link href="/contact" className="btn btn-ghost mt-8">Ask us for directions</Link>
        </section>
      </div>
    </>
  );
}
