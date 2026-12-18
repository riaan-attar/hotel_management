import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/motion/Reveal";
import { faqGroups } from "@/content/site";

export const metadata: Metadata = { title: "FAQ", description: "Answers about booking, payment and your stay." };

export default function FAQ() {
  const ld = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faqGroups.flatMap((g) => g.items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <PageHero kicker="FAQ" title="Questions, answered" />
      <div className="mx-auto max-w-3xl space-y-14 px-4 py-16 sm:px-6">
        {faqGroups.map((g) => (
          <section key={g.group} aria-labelledby={g.group}>
            <Reveal><h2 id={g.group} className="text-3xl font-semibold">{g.group}</h2></Reveal>
            <Reveal delay={80}>
              <div className="mt-5 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-paper">
                {g.items.map(([q, a]) => (
                  <details key={q} className="group p-6">
                    <summary className="flex min-h-11 items-center justify-between gap-4 text-lg font-semibold">{q}<span aria-hidden className="text-clay transition-transform group-open:rotate-45">+</span></summary>
                    <p className="pb-1 pt-2 text-muted">{a}</p>
                  </details>
                ))}
              </div>
            </Reveal>
          </section>
        ))}
        <p className="text-muted">Still stuck? <Link href="/contact" className="font-semibold text-clay underline underline-offset-4">Contact us</Link>.</p>
      </div>
    </>
  );
}
