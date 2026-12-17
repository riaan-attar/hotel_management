import type { Metadata } from "next";
import Link from "next/link";
import { getCottages } from "@/lib/data";
import { CottageCard } from "@/components/CottageCard";
import { SearchBar } from "@/components/SearchBar";
import { parse, nightsBetween } from "@/lib/dates";
import { Suspense } from "react";
import { CottageSkeleton } from "@/components/CottageCard";

export const metadata: Metadata = { title: "Cottages" };

type SP = Promise<{ in?: string; out?: string; guests?: string }>;

async function Results({ sp }: { sp: Awaited<SP> }) {
  const a = parse(sp.in), b = parse(sp.out);
  const valid = a && b && nightsBetween(a, b) > 0;
  const guests = Math.min(Math.max(Number(sp.guests) || 1, 1), 20);
  const cottages = await getCottages({ checkIn: valid ? sp.in : undefined, checkOut: valid ? sp.out : undefined, guests });
  const q = valid ? new URLSearchParams({ in: sp.in!, out: sp.out!, guests: String(guests) }).toString() : `guests=${guests}`;

  if (!cottages.length) {
    return (
      <div className="mt-8 rounded-2xl border border-line bg-paper p-8">
        <p className="font-display text-xl font-semibold">No cottages free for those dates</p>
        <p className="mt-2 text-muted">Try nearby dates or fewer guests.</p>
        <Link href="/cottages" className="btn btn-ghost mt-5">Clear search</Link>
      </div>
    );
  }
  return (
    <>
      <p className="mt-6 text-sm text-muted" aria-live="polite">{cottages.length} {cottages.length === 1 ? "cottage" : "cottages"} {valid ? "available" : "to choose from"}</p>
      <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {cottages.map((c) => <CottageCard key={c.id} c={c} query={q} />)}
      </div>
    </>
  );
}

export default async function CottagesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-semibold">Choose your cottage</h1>
      <div className="mt-6"><SearchBar defaults={{ in: sp.in, out: sp.out, guests: Number(sp.guests) || 2 }} /></div>
      <Suspense key={JSON.stringify(sp)} fallback={<div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"><CottageSkeleton /><CottageSkeleton /><CottageSkeleton /></div>}>
        <Results sp={sp} />
      </Suspense>
    </div>
  );
}
