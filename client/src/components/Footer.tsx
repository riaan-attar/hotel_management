import Link from "next/link";
import type { Hotel } from "@/lib/data";

export function Footer({ hotel }: { hotel: Hotel | null }) {
  return (
    <footer className="mt-24 bg-forest text-cream">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3 sm:px-6">
        <div>
          <p className="font-display text-xl font-semibold">{hotel?.name ?? "Cottages"}</p>
          {hotel?.address && (
            <p className="mt-2 text-sm text-cream/80">{[hotel.address, hotel.city, hotel.state].filter(Boolean).join(", ")}</p>
          )}
        </div>
        <div className="text-sm text-cream/80">
          <p className="font-semibold text-cream">Contact</p>
          {hotel?.phone && <p className="mt-2"><a className="underline" href={`tel:${hotel.phone}`}>{hotel.phone}</a></p>}
          {hotel?.email && <p className="mt-1"><a className="underline" href={`mailto:${hotel.email}`}>{hotel.email}</a></p>}
        </div>
        <div className="text-sm text-cream/80">
          <p className="font-semibold text-cream">Guests</p>
          <ul className="mt-2 space-y-1">
            <li><Link className="underline" href="/booking">Find my booking</Link></li>
            <li><Link className="underline" href="/policies">Policies</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
