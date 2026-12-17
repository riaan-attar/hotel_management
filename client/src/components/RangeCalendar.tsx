"use client";

import { useState } from "react";
import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, startOfMonth, isBefore, isSameDay } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { iso, rangeFree, today, addDays } from "@/lib/dates";

type Props = {
  checkIn: Date | null;
  checkOut: Date | null;
  blocked: Set<string>;
  onChange: (checkIn: Date | null, checkOut: Date | null) => void;
};

export function RangeCalendar({ checkIn, checkOut, blocked, onChange }: Props) {
  const [month, setMonth] = useState(() => startOfMonth(checkIn ?? today()));
  const [hover, setHover] = useState<Date | null>(null);
  const start = today();

  function pick(d: Date) {
    if (!checkIn || checkOut) return onChange(d, null);
    if (!isBefore(checkIn, d)) return onChange(d, null);
    if (!rangeFree(checkIn, d, blocked)) return onChange(d, null);
    onChange(checkIn, d);
  }

  const preview = checkIn && !checkOut && hover && isBefore(checkIn, hover) && rangeFree(checkIn, hover, blocked) ? hover : checkOut;

  return (
    <div className="grid gap-6 sm:grid-cols-2" onMouseLeave={() => setHover(null)}>
      {[0, 1].map((offset) => {
        const m = addMonths(month, offset);
        const days = eachDayOfInterval({ start: startOfMonth(m), end: endOfMonth(m) });
        return (
          <div key={offset} className={cn(offset === 1 && "hidden sm:block")}>
            <div className="mb-2 flex h-11 items-center justify-between">
              {offset === 0 ? (
                <button type="button" aria-label="Previous month" disabled={!isBefore(start, startOfMonth(month))}
                  onClick={() => setMonth(addMonths(month, -1))}
                  className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-sand disabled:opacity-30">
                  <ChevronLeft size={20} aria-hidden />
                </button>
              ) : <span className="w-11" />}
              <p className="font-display text-lg font-semibold" aria-live="polite">{format(m, "MMMM yyyy")}</p>
              {(offset === 1 || true) && (
                <button type="button" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}
                  className={cn("flex h-11 w-11 items-center justify-center rounded-full hover:bg-sand", offset === 0 && "sm:invisible")}>
                  <ChevronRight size={20} aria-hidden />
                </button>
              )}
            </div>
            <div className="grid grid-cols-7 text-center text-xs font-medium text-muted" aria-hidden>
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => <span key={d} className="py-1">{d}</span>)}
            </div>
            <div className="grid grid-cols-7">
              {Array.from({ length: getDay(days[0]) }).map((_, i) => <span key={`b${i}`} />)}
              {days.map((d) => {
                const key = iso(d);
                const past = isBefore(d, start);
                const taken = blocked.has(key);
                // A taken night can still be a checkout day.
                const asCheckout = !!checkIn && !checkOut && isBefore(checkIn, d) && rangeFree(checkIn, d, blocked);
                const disabled = past || (taken && !asCheckout);
                const isStart = !!checkIn && isSameDay(d, checkIn);
                const isEnd = !!checkOut && isSameDay(d, checkOut);
                const inRange = !!checkIn && !!preview && d > checkIn && d < preview;
                const selected = isStart || isEnd;
                return (
                  <button key={key} type="button" disabled={disabled}
                    onClick={() => pick(d)} onMouseEnter={() => setHover(d)}
                    aria-label={`${format(d, "EEEE d MMMM yyyy")}${taken ? ", unavailable" : ""}${isStart ? ", check-in" : ""}${isEnd ? ", check-out" : ""}`}
                    aria-pressed={selected}
                    className={cn(
                      "relative flex h-11 items-center justify-center text-sm transition-colors",
                      inRange && "bg-forest-soft",
                      selected && "rounded-full bg-forest font-semibold text-white",
                      !selected && !disabled && "rounded-full hover:bg-sand",
                      disabled && "text-muted/50",
                      taken && !past && "line-through"
                    )}>
                    {format(d, "d")}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export { addDays };
