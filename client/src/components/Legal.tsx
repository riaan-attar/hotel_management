import { PageHero } from "./PageHero";

export function Legal({ kicker, title, updated, sections }: {
  kicker: string; title: string; updated: string; sections: { h: string; p: string[] }[];
}) {
  return (
    <>
      <PageHero kicker={kicker} title={title} intro={`Last updated ${updated}.`} />
      <div className="mx-auto max-w-2xl space-y-10 px-4 py-14 leading-relaxed sm:px-6">
        {sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-2xl font-semibold">{s.h}</h2>
            {s.p.map((t, i) => <p key={i} className="mt-3 text-ink/85">{t}</p>)}
          </section>
        ))}
      </div>
    </>
  );
}
