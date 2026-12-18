import Link from "next/link";
import { Users } from "lucide-react";
import type { Cottage } from "@/lib/data";
import { inr } from "@/lib/utils";
import { CottagePhoto } from "./CottagePhoto";
import { TiltCard } from "./motion/TiltCard";

export function CottageCard({ c, query }: { c: Cottage; query?: string }) {
  return (
    <TiltCard>
      <Link href={`/cottages/${c.slug}${query ? `?${query}` : ""}`}
        className="group block overflow-hidden rounded-3xl border border-line bg-paper shadow-[0_20px_50px_-25px_rgb(0_0_0/.8)] transition-[box-shadow,border-color] duration-300 hover:border-clay/60 hover:shadow-[0_0_50px_-10px_rgb(var(--c-glow)/.35)]">
        <div className="relative aspect-[4/3] overflow-hidden">
          <CottagePhoto src={c.images[0]} alt={c.name} className="transition-transform duration-700 group-hover:scale-105" />
          <span className="absolute left-4 top-4 rounded-full bg-black/55 px-3 py-1 text-xs font-medium backdrop-blur">{c.type_name}</span>
        </div>
        <div className="p-5">
          <h3 className="text-2xl font-semibold">{c.name}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Users size={16} aria-hidden /> Sleeps {c.max_occupancy}</p>
          {c.amenities.length > 0 && <p className="mt-3 line-clamp-1 text-sm text-muted">{c.amenities.slice(0, 4).join(" · ")}</p>}
          <p className="mt-4 border-t border-line pt-4">
            <span className="text-xl font-semibold text-clay">{inr(c.price_per_night)}</span>
            <span className="text-sm text-muted"> / night + taxes</span>
          </p>
        </div>
      </Link>
    </TiltCard>
  );
}

export function CottageSkeleton() {
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-paper" aria-hidden>
      <div className="skeleton aspect-[4/3]" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-6 w-2/3 rounded" />
        <div className="skeleton h-4 w-1/3 rounded" />
        <div className="skeleton h-5 w-1/2 rounded" />
      </div>
    </div>
  );
}
