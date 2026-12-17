import Link from "next/link";
import { Phone } from "lucide-react";
import type { Hotel } from "@/lib/data";

export function Header({ hotel }: { hotel: Hotel | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="font-display text-xl font-semibold text-forest">{hotel?.name ?? "Cottages"}</Link>
        <nav aria-label="Main" className="flex items-center gap-1 text-sm font-medium sm:gap-3">
          <Link href="/cottages" className="flex min-h-11 items-center rounded-full px-3 hover:bg-sand">Cottages</Link>
          <Link href="/booking" className="hidden min-h-11 items-center rounded-full px-3 hover:bg-sand sm:flex">My booking</Link>
          {hotel?.phone && (
            <a href={`tel:${hotel.phone}`} aria-label={`Call ${hotel.phone}`} className="btn btn-ghost !min-h-10 !px-4">
              <Phone size={16} aria-hidden /> <span className="hidden sm:inline">{hotel.phone}</span>
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}
