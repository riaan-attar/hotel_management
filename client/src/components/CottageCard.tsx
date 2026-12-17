import Link from "next/link";
import { Users } from "lucide-react";
import type { Cottage } from "@/lib/data";
import { inr } from "@/lib/utils";
import { CottagePhoto } from "./CottagePhoto";

export function CottageCard({ c, query }: { c: Cottage; query?: string }) {
  return (
    <Link href={`/cottages/${c.slug}${query ? `?${query}` : ""}`}
      className="group block overflow-hidden rounded-2xl border border-line bg-paper transition-shadow duration-300 hover:shadow-lg">
      <div className="relative aspect-[4/3] overflow-hidden">
        <CottagePhoto src={c.images[0]} alt={c.name} className="transition-transform duration-500 group-hover:scale-105" />
      </div>
      <div className="p-5">
        <p className="text-sm font-medium text-clay">{c.type_name}</p>
        <h3 className="mt-1 text-xl font-semibold">{c.name}</h3>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <Users size={16} aria-hidden /> Sleeps {c.max_occupancy}
        </p>
        {c.amenities.length > 0 && (
          <p className="mt-3 line-clamp-1 text-sm text-muted">{c.amenities.slice(0, 4).join(" · ")}</p>
        )}
        <p className="mt-4 border-t border-line pt-4">
          <span className="text-xl font-semibold">{inr(c.price_per_night)}</span>
          <span className="text-sm text-muted"> / night + taxes</span>
        </p>
      </div>
    </Link>
  );
}

export function CottageSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-paper" aria-hidden>
      <div className="skeleton aspect-[4/3]" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-4 w-20 rounded" />
        <div className="skeleton h-6 w-2/3 rounded" />
        <div className="skeleton h-4 w-1/3 rounded" />
      </div>
    </div>
  );
}
