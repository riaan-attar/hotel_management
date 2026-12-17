"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { lookupBooking, type BookingLookup } from "@/lib/api";
import { pretty } from "@/lib/dates";
import { inr } from "@/lib/utils";

export function BookingStatus({ initialNumber, initialPhone, justBooked }: { initialNumber?: string; initialPhone?: string; justBooked: boolean }) {
  const [number, setNumber] = useState(initialNumber ?? "");
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [data, setData] = useState<BookingLookup | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const find = useCallback(async (n: string, p: string) => {
    setLoading(true); setError("");
    try { setData(await lookupBooking(n.trim(), p.trim())); }
    catch (e) { setData(null); setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!initialNumber || !initialPhone) return;
    const t = setTimeout(() => find(initialNumber, initialPhone), 0);
    return () => clearTimeout(t);
  }, [initialNumber, initialPhone, find]);

  // After paying, the webhook may land a moment after the redirect. Re-check a few times.
  useEffect(() => {
    if (!justBooked || !data || data.status !== "pending") return;
    const t = setTimeout(() => find(number, phone), 3000);
    return () => clearTimeout(t);
  }, [justBooked, data, find, number, phone]);

  const confirmed = data && ["confirmed", "checked_in", "checked_out"].includes(data.status);

  return (
    <>
      {data && justBooked ? (
        <div className="text-center">
          {confirmed ? <CheckCircle2 className="mx-auto text-forest" size={48} aria-hidden /> : <Clock className="mx-auto text-clay" size={48} aria-hidden />}
          <h1 className="mt-3 text-4xl font-semibold">{confirmed ? "You're booked" : "Confirming your payment"}</h1>
          <p className="mt-2 text-muted">{confirmed ? "We've saved your dates. Keep your booking number handy." : "This usually takes a few seconds. You can refresh this page."}</p>
        </div>
      ) : <h1 className="text-4xl font-semibold">Find my booking</h1>}

      {!data && (
        <form className="mt-8 space-y-5" onSubmit={(e) => { e.preventDefault(); find(number, phone); }}>
          <div>
            <label htmlFor="bn" className="mb-1 block text-sm font-medium">Booking number</label>
            <input id="bn" className="field" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="BKG-241217-AB12C" required />
          </div>
          <div>
            <label htmlFor="ph" className="mb-1 block text-sm font-medium">Phone number used to book</label>
            <input id="ph" type="tel" className="field" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>
          {error && <p role="alert" className="text-danger">{error}</p>}
          <button className="btn btn-primary" disabled={loading}>{loading && <Loader2 className="animate-spin" size={18} aria-hidden />} Find booking</button>
        </form>
      )}

      {data && (
        <div className="mt-8 overflow-hidden rounded-2xl border border-line bg-paper">
          <div className="flex items-center justify-between border-b border-line bg-forest-soft p-4">
            <p className="font-mono text-sm font-semibold">{data.bookingNumber}</p>
            <StatusPill status={data.status} />
          </div>
          <dl className="divide-y divide-line text-sm">
            {[
              ["Cottage", data.cottage], ["Guest", data.guestName],
              ["Check-in", pretty(data.checkIn)], ["Check-out", pretty(data.checkOut)],
              ["Nights", String(data.nights)],
              ["Guests", `${data.adults} adults${data.children ? `, ${data.children} children` : ""}`],
              ["Total", data.total != null ? inr(Number(data.total)) : "-"],
              ["Paid", inr(Number(data.paid))],
            ].map(([k, v]) => <div key={k} className="flex justify-between gap-4 p-4"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
        </div>
      )}
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    pending: ["Awaiting payment", "bg-amber-100 text-amber-900"],
    confirmed: ["Confirmed", "bg-green-100 text-green-900"],
    checked_in: ["Checked in", "bg-green-100 text-green-900"],
    checked_out: ["Completed", "bg-sand text-ink"],
    cancelled: ["Cancelled", "bg-red-100 text-red-900"],
    no_show: ["No show", "bg-red-100 text-red-900"],
  };
  const [label, cls] = map[status] ?? [status, "bg-sand"];
  return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${cls}`}>{status === "cancelled" && <XCircle size={14} aria-hidden />}{label}</span>;
}
