"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addDays, format } from "date-fns";
import { Search } from "lucide-react";

export function SearchBar({ defaults }: { defaults?: { in?: string; out?: string; guests?: number } }) {
  const router = useRouter();
  const min = format(new Date(), "yyyy-MM-dd");
  const [inD, setIn] = useState(defaults?.in ?? "");
  const [outD, setOut] = useState(defaults?.out ?? "");
  const [guests, setGuests] = useState(defaults?.guests ?? 2);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (inD && outD) { p.set("in", inD); p.set("out", outD); }
    p.set("guests", String(guests));
    router.push(`/cottages?${p}`);
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-3xl bg-paper p-4 shadow-xl sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end sm:p-5">
      <label className="block text-left text-sm font-medium">Check-in
        <input type="date" className="field mt-1" min={min} value={inD}
          onChange={(e) => { setIn(e.target.value); if (outD && e.target.value >= outD) setOut(""); }} />
      </label>
      <label className="block text-left text-sm font-medium">Check-out
        <input type="date" className="field mt-1" min={inD ? format(addDays(new Date(inD), 1), "yyyy-MM-dd") : min} value={outD}
          onChange={(e) => setOut(e.target.value)} />
      </label>
      <label className="block text-left text-sm font-medium">Guests
        <select className="field mt-1" value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <button className="btn btn-primary" type="submit"><Search size={18} aria-hidden /> Search</button>
    </form>
  );
}
