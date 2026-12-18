import type { Metadata } from "next";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getHotel } from "@/lib/data";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/motion/Reveal";

export const metadata: Metadata = { title: "Contact", description: "Call, WhatsApp or email us." };

export default async function Contact() {
  const hotel = await getHotel();
  const digits = (hotel?.phone ?? "").replace(/\D/g, "");
  const wa = digits ? `https://wa.me/${digits.length === 10 ? "91" + digits : digits}` : null;
  const addr = [hotel?.address, hotel?.city, hotel?.state].filter(Boolean).join(", ");
  const maps = addr ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${hotel?.name ?? ""} ${addr}`)}` : null;

  const cards = [
    hotel?.phone && { icon: Phone, title: "Call us", text: hotel.phone, href: `tel:${hotel.phone}`, cta: "Call now" },
    wa && { icon: MessageCircle, title: "WhatsApp", text: "Message us for photos, directions or questions.", href: wa, cta: "Open WhatsApp" },
    hotel?.email && { icon: Mail, title: "Email", text: hotel.email, href: `mailto:${hotel.email}`, cta: "Send an email" },
    addr && { icon: MapPin, title: "Visit", text: addr, href: maps!, cta: "Open in Maps" },
  ].filter(Boolean) as { icon: typeof Phone; title: string; text: string; href: string; cta: string }[];

  return (
    <>
      <PageHero kicker="Contact" title="We are happy to help" intro="Questions about a cottage, your dates or getting here? Reach us any of these ways." />
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        {cards.length ? (
          <div className="grid gap-6 sm:grid-cols-2">
            {cards.map((c, i) => (
              <Reveal key={c.title} delay={i * 90}>
                <a href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer"
                  className="glass group flex h-full flex-col rounded-3xl p-7 transition-shadow hover:shadow-[0_0_50px_-12px_rgb(var(--c-glow)/.4)]">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-clay/15 text-clay"><c.icon size={24} aria-hidden /></span>
                  <h2 className="mt-5 text-2xl font-semibold">{c.title}</h2>
                  <p className="mt-2 break-words text-muted">{c.text}</p>
                  <span className="mt-5 font-semibold text-clay underline-offset-4 group-hover:underline">{c.cta}</span>
                </a>
              </Reveal>
            ))}
          </div>
        ) : <p className="rounded-3xl border border-line bg-paper p-8 text-muted">Contact details are being updated. Please check back soon.</p>}

        <Reveal>
          <div className="mt-10 flex items-start gap-4 rounded-3xl border border-line bg-paper p-7">
            <Clock className="mt-1 shrink-0 text-clay" aria-hidden />
            <div>
              <h2 className="text-xl font-semibold">Arrival times</h2>
              <p className="mt-1 text-muted">Check-in is from {hotel?.check_in_time?.slice(0, 5) ?? "14:00"} and check-out is by {hotel?.check_out_time?.slice(0, 5) ?? "11:00"}. Arriving outside these times? Tell us in advance.</p>
            </div>
          </div>
        </Reveal>
      </div>
    </>
  );
}
