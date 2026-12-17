import Link from "next/link";
import { CalendarCheck, Leaf, ShieldCheck, Wifi } from "lucide-react";
import { getCottages, getHotel } from "@/lib/data";
import { CottageCard } from "@/components/CottageCard";
import { SearchBar } from "@/components/SearchBar";

export const revalidate = 60;

export default async function Home() {
  const [hotel, cottages] = await Promise.all([getHotel(), getCottages()]);
  const featured = cottages.slice(0, 3);
  const location = [hotel?.city, hotel?.state].filter(Boolean).join(", ");

  return (
    <>
      <section className="bg-gradient-to-b from-forest to-[#2c5640] px-4 pb-16 pt-14 text-center text-cream sm:px-6 sm:pb-24 sm:pt-24">
        <div className="mx-auto max-w-3xl">
          {location && <p className="text-sm font-medium uppercase tracking-widest text-cream/80">{location}</p>}
          <h1 className="mt-3 text-4xl font-semibold sm:text-6xl">A quiet cottage of your own</h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-cream/85">
            Private stays at {hotel?.name ?? "our cottages"}. See what&apos;s free on your dates and book in a few minutes.
          </p>
        </div>
        <div className="mx-auto mt-10 max-w-4xl"><SearchBar /></div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-3xl font-semibold">Our cottages</h2>
          <Link href="/cottages" className="text-sm font-semibold text-clay underline underline-offset-4">View all</Link>
        </div>
        {featured.length ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((c) => <CottageCard key={c.id} c={c} />)}
          </div>
        ) : (
          <p className="mt-8 rounded-2xl border border-line bg-paper p-8 text-muted">Cottages will appear here soon. Call us to book in the meantime.</p>
        )}
      </section>

      <section className="mx-auto mt-20 grid max-w-6xl gap-8 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        {[
          { icon: CalendarCheck, t: "Live availability", d: "The calendar shows exactly which nights are free." },
          { icon: ShieldCheck, t: "Secure payment", d: "Pay online with UPI, card or net banking via Razorpay." },
          { icon: Leaf, t: "Private cottages", d: "Your own space, set among the trees." },
          { icon: Wifi, t: "Comforts included", d: "Amenities are listed on every cottage page." },
        ].map(({ icon: Icon, t, d }) => (
          <div key={t}>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-forest-soft text-forest"><Icon size={22} aria-hidden /></span>
            <h3 className="mt-4 text-lg font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto mt-20 max-w-3xl px-4 sm:px-6">
        <h2 className="text-3xl font-semibold">Good to know</h2>
        <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-paper">
          {[
            ["What time is check-in and check-out?", `Check-in is from ${hotel?.check_in_time?.slice(0, 5) ?? "14:00"} and check-out is by ${hotel?.check_out_time?.slice(0, 5) ?? "11:00"}.`],
            ["How does payment work?", "You pay the full amount online when you book. Your dates are held for 15 minutes while you pay."],
            ["Can I change or cancel?", "Call us and we'll help. See the policies page for details."],
          ].map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="flex min-h-11 items-center font-semibold">{q}</summary>
              <p className="pb-2 text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
