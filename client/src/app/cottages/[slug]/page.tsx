import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check, Users } from "lucide-react";
import { getCottage } from "@/lib/data";
import { Gallery } from "@/components/Gallery";
import { ReservePanel } from "@/components/ReservePanel";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ in?: string; out?: string; guests?: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await getCottage((await params).slug);
  return c ? { title: c.name, description: c.description ?? c.type_description } : { title: "Cottage" };
}

export default async function CottagePage({ params, searchParams }: P) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const c = await getCottage(slug);
  if (!c) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
        <div>
          <Gallery images={c.images} name={c.name} />
          <p className="mt-8 text-sm font-medium text-clay">{c.type_name}</p>
          <h1 className="mt-1 text-4xl font-semibold">{c.name}</h1>
          <p className="mt-2 flex items-center gap-2 text-muted"><Users size={18} aria-hidden /> Sleeps up to {c.max_occupancy}</p>
          <p className="mt-6 max-w-prose text-lg leading-relaxed">{c.description || c.type_description}</p>

          {c.amenities.length > 0 && (
            <>
              <h2 className="mt-10 text-2xl font-semibold">What&apos;s included</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {c.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-3"><Check size={18} className="text-forest" aria-hidden /> {a}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        <ReservePanel cottage={{ id: c.id, slug: c.slug, name: c.name, price: c.price_per_night, max: c.max_occupancy }}
          initial={{ in: sp.in, out: sp.out, guests: Number(sp.guests) || 2 }} />
      </div>
    </div>
  );
}
