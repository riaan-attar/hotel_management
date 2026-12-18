import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import type { Hotel } from "@/lib/data";
import { NAV } from "./nav";

export function Footer({ hotel }: { hotel: Hotel | null }) {
  const addr = [hotel?.address, hotel?.city, hotel?.state].filter(Boolean).join(", ");
  return (
    <footer className="theme-dark relative mt-28 border-t border-white/10 bg-[#08100c]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <p className="font-display text-2xl font-semibold">{hotel?.name ?? "Cottages"}</p>
          <p className="mt-3 max-w-xs text-sm text-muted">Private cottages among the trees. Book online and pay securely.</p>
          <Link href="/cottages" className="btn btn-primary mt-6">Book a cottage</Link>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-clay">Explore</p>
          <ul className="mt-4 space-y-2 text-sm">
            {NAV.map((l) => <li key={l.href}><Link className="text-muted hover:text-ink" href={l.href}>{l.label}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-clay">Guests</p>
          <ul className="mt-4 space-y-2 text-sm">
            {[["/booking", "Find my booking"], ["/faq", "FAQ"], ["/policies", "Policies"], ["/terms", "Terms"], ["/privacy", "Privacy"]].map(([h, l]) => (
              <li key={h}><Link className="text-muted hover:text-ink" href={h}>{l}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-clay">Find us</p>
          <ul className="mt-4 space-y-3 text-sm text-muted">
            {addr && <li className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0" aria-hidden />{addr}</li>}
            {hotel?.phone && <li className="flex gap-2"><Phone size={16} className="mt-0.5 shrink-0" aria-hidden /><a className="hover:text-ink" href={`tel:${hotel.phone}`}>{hotel.phone}</a></li>}
            {hotel?.email && <li className="flex gap-2"><Mail size={16} className="mt-0.5 shrink-0" aria-hidden /><a className="break-all hover:text-ink" href={`mailto:${hotel.email}`}>{hotel.email}</a></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-muted">© {new Date().getFullYear()} {hotel?.name ?? "Cottages"}. All rights reserved.</div>
    </footer>
  );
}
