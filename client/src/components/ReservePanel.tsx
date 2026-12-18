"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { supabase } from "@/lib/supabase";
import { iso, nightsBetween, parse, rangeFree, today } from "@/lib/dates";
import { inr } from "@/lib/utils";
import { RangeCalendar } from "./RangeCalendar";
import { Stepper } from "./Stepper";

type Props = {
  cottage: { id: string; slug: string; name: string; price: number; max: number };
  initial: { in?: string; out?: string; guests: number };
};

export function ReservePanel({ cottage, initial }: Props) {
  const [rawA, setA] = useState<Date | null>(parse(initial.in));
  const [rawB, setB] = useState<Date | null>(parse(initial.out));
  const [guests, setGuests] = useState(Math.min(initial.guests, cottage.max));
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const from = today();
    supabase.rpc("get_unavailable_dates", { p_room_id: cottage.id, p_from: iso(from), p_to: iso(addDays(from, 365)) })
      .then(({ data }) => {
        setBlocked(new Set(((data as { night: string }[] | null) ?? []).map((r) => r.night)));
        setLoading(false);
      });
  }, [cottage.id]);

  // Ignore a preselected range that turned out to be taken.
  const stale = !loading && !!rawA && !!rawB && !rangeFree(rawA, rawB, blocked);
  const a = stale ? null : rawA;
  const b = stale ? null : rawB;

  const nights = a && b ? nightsBetween(a, b) : 0;
  const href = useMemo(() => {
    if (!a || !b) return "#";
    return `/book?${new URLSearchParams({ cottage: cottage.slug, in: iso(a), out: iso(b), adults: String(guests), children: "0" })}`;
  }, [a, b, cottage.slug, guests]);

  return (
    <aside className="surface-light h-fit rounded-3xl border border-line bg-paper p-5 shadow-2xl lg:sticky lg:top-24" aria-label="Reserve this cottage">
      <p><span className="text-3xl font-semibold">{inr(cottage.price)}</span> <span className="text-muted">/ night + taxes</span></p>
      <div className="mt-4 min-h-[22rem]">
        {loading ? <div className="skeleton h-80 rounded-xl" aria-label="Loading availability" /> :
          <RangeCalendar checkIn={a} checkOut={b} blocked={blocked} onChange={(x, y) => { setA(x); setB(y); }} />}
      </div>
      <p className="mt-3 text-sm text-muted" aria-live="polite">
        {a && b ? `${format(a, "d MMM")} to ${format(b, "d MMM")} · ${nights} ${nights === 1 ? "night" : "nights"}`
          : a ? "Now pick your check-out date" : "Pick your check-in date"}
      </p>
      <div className="mt-2 border-t border-line pt-2">
        <Stepper label="Guests" hint={`Up to ${cottage.max}`} value={guests} min={1} max={cottage.max} onChange={setGuests} />
      </div>
      {nights > 0 && (
        <p className="mt-2 flex justify-between border-t border-line pt-4 font-semibold">
          <span>{inr(cottage.price)} × {nights}</span><span>{inr(cottage.price * nights)}</span>
        </p>
      )}
      <Link href={href} aria-disabled={!nights} onClick={(e) => !nights && e.preventDefault()}
        className={`btn btn-primary mt-4 w-full ${!nights ? "pointer-events-none opacity-50" : ""}`}>
        {nights ? "Reserve" : "Select dates"}
      </Link>
      <p className="mt-2 text-center text-xs text-muted">Taxes are added at the next step. You won&apos;t pay yet.</p>
    </aside>
  );
}
