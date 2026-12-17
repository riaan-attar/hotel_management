"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, format } from "date-fns";
import { Check, Loader2, Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { createBooking, verifyPayment, type BookingCreated } from "@/lib/api";
import { iso, nightsBetween, parse, rangeFree, today } from "@/lib/dates";
import { cn, inr } from "@/lib/utils";
import { CottagePhoto } from "./CottagePhoto";
import { RangeCalendar } from "./RangeCalendar";
import { Stepper } from "./Stepper";

type Cottage = { id: string; slug: string; name: string; price: number; max: number; image?: string };
type Props = {
  cottage: Cottage; gstRate: number; checkInTime: string; checkOutTime: string;
  initial: { in?: string; out?: string; adults: number; children: number };
};

declare global {
  interface Window { Razorpay?: new (o: Record<string, unknown>) => { open(): void; on(e: string, cb: (r: unknown) => void): void } }
}

const STEPS = ["Dates & guests", "Your details", "Review & pay"];

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((res) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => res(true);
    s.onerror = () => res(false);
    document.body.appendChild(s);
  });
}

export function BookingFlow({ cottage, gstRate, checkInTime, checkOutTime, initial }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Date | null>(parse(initial.in));
  const [b, setB] = useState<Date | null>(parse(initial.out));
  const [adults, setAdults] = useState(Math.min(Math.max(initial.adults, 1), cottage.max));
  const [children, setChildren] = useState(Math.min(initial.children, Math.max(cottage.max - initial.adults, 0)));
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [form, setForm] = useState({ fullName: "", phone: "", email: "", specialRequests: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState<BookingCreated | null>(null);

  useEffect(() => {
    const from = today();
    supabase.rpc("get_unavailable_dates", { p_room_id: cottage.id, p_from: iso(from), p_to: iso(addDays(from, 365)) })
      .then(({ data }) => setBlocked(new Set(((data as { night: string }[] | null) ?? []).map((r) => r.night))));
  }, [cottage.id]);

  const nights = a && b ? nightsBetween(a, b) : 0;
  const subtotal = cottage.price * nights;
  const tax = Math.round(subtotal * gstRate) / 100;
  const total = subtotal + tax;
  const datesOk = !!a && !!b && nights > 0 && rangeFree(a, b, blocked);

  function validate() {
    const e: Record<string, string> = {};
    if (form.fullName.trim().length < 2) e.fullName = "Enter your full name.";
    if (!/^\+?[0-9 ()-]{8,15}$/.test(form.phone.trim())) e.phone = "Enter a valid phone number, e.g. 98765 43210.";
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = "That email doesn't look right.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function pay() {
    if (!a || !b) return;
    setBusy(true); setError("");
    let created: BookingCreated;
    try {
      created = await createBooking({
        roomId: cottage.id, checkIn: iso(a), checkOut: iso(b), adults, children,
        fullName: form.fullName.trim(), phone: form.phone.trim(), email: form.email.trim(), specialRequests: form.specialRequests.trim(),
      });
    } catch (e) {
      setBusy(false); setError((e as Error).message);
      return;
    }
    if (created.keyId === "demo") { setDemo(created); return; }
    const ok = await loadRazorpay();
    if (!ok || !window.Razorpay) { setBusy(false); setError("Could not load the payment window. Check your connection and try again."); return; }

    const done = (query: string) => router.push(`/booking?${query}`);
    const rz = new window.Razorpay({
      key: created.keyId, amount: created.amountPaise, currency: "INR", order_id: created.orderId,
      name: "Cottage booking", description: `${cottage.name}, ${nights} ${nights === 1 ? "night" : "nights"}`,
      prefill: { name: form.fullName, contact: form.phone, email: form.email },
      theme: { color: "#1f3d2b" },
      modal: { ondismiss: () => { setBusy(false); setError("Payment was not completed. Your dates are held for a few minutes. Press Pay to try again."); } },
      handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        const q = new URLSearchParams({ number: created.bookingNumber, phone: form.phone.trim(), new: "1" });
        try {
          await verifyPayment({ invoiceId: created.invoiceId, orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature });
        } catch { /* the webhook will confirm; the status page shows the latest state */ }
        done(q.toString());
      },
    });
    rz.on("payment.failed", () => { setBusy(false); setError("The payment failed. You haven't been charged. Please try again."); });
    rz.open();
  }

  const guestsTotal = adults + children;

  async function demoPay(success: boolean) {
    const c = demo;
    if (!c) return;
    setDemo(null);
    if (!success) { setBusy(false); setError("Demo payment cancelled. Your dates are held for a few minutes. Press Pay to try again."); return; }
    try {
      await verifyPayment({ invoiceId: c.invoiceId, orderId: c.orderId, paymentId: `demo_pay_${c.orderId}`, signature: "demo" });
    } catch (e) { setBusy(false); setError((e as Error).message); return; }
    router.push(`/booking?${new URLSearchParams({ number: c.bookingNumber, phone: form.phone.trim(), new: "1" })}`);
  }

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]">
      <div>
        <ol className="flex gap-2 text-sm" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined}
              className={cn("flex flex-1 items-center gap-2 border-b-4 pb-2 font-medium", i <= step ? "border-forest text-forest" : "border-line text-muted")}>
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs", i < step ? "bg-forest text-white" : "bg-sand")}>
                {i < step ? <Check size={14} aria-hidden /> : i + 1}
              </span>
              <span className="hidden sm:inline">{s}</span>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <section className="mt-8" aria-labelledby="s0">
            <h2 id="s0" className="text-2xl font-semibold">When are you staying?</h2>
            <div className="mt-4 rounded-2xl border border-line bg-paper p-4">
              <RangeCalendar checkIn={a} checkOut={b} blocked={blocked} onChange={(x, y) => { setA(x); setB(y); }} />
            </div>
            <p className="mt-3 text-sm text-muted" aria-live="polite">
              {datesOk ? `${format(a!, "EEE d MMM")} to ${format(b!, "EEE d MMM")} · ${nights} ${nights === 1 ? "night" : "nights"}` : a && !b ? "Now pick your check-out date." : "Pick your check-in and check-out dates."}
            </p>
            <div className="mt-6 rounded-2xl border border-line bg-paper px-4 py-2">
              <Stepper label="Adults" value={adults} min={1} max={cottage.max - children} onChange={setAdults} />
              <Stepper label="Children" hint="Under 12" value={children} min={0} max={cottage.max - adults} onChange={setChildren} />
            </div>
            <p className="mt-2 text-sm text-muted">This cottage sleeps up to {cottage.max}.</p>
            <button className="btn btn-primary mt-6" disabled={!datesOk} onClick={() => setStep(1)}>Continue</button>
          </section>
        )}

        {step === 1 && (
          <form className="mt-8" noValidate aria-labelledby="s1" onSubmit={(e) => { e.preventDefault(); if (validate()) setStep(2); }}>
            <h2 id="s1" className="text-2xl font-semibold">Who&apos;s staying?</h2>
            <div className="mt-4 space-y-5">
              <Field id="fullName" label="Full name" error={errors.fullName}>
                <input id="fullName" className="field" autoComplete="name" value={form.fullName} aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? "fullName-err" : undefined}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </Field>
              <Field id="phone" label="Phone number" hint="We'll call or WhatsApp only about your stay." error={errors.phone}>
                <input id="phone" className="field" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "phone-err" : "phone-hint"}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Field>
              <Field id="email" label="Email (optional)" error={errors.email}>
                <input id="email" className="field" type="email" autoComplete="email" value={form.email} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined}
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Field>
              <Field id="req" label="Special requests (optional)">
                <textarea id="req" className="field min-h-24" maxLength={500} value={form.specialRequests}
                  onChange={(e) => setForm({ ...form, specialRequests: e.target.value })} />
              </Field>
            </div>
            <div className="mt-6 flex gap-3">
              <button type="button" className="btn btn-ghost" onClick={() => setStep(0)}>Back</button>
              <button type="submit" className="btn btn-primary">Review booking</button>
            </div>
          </form>
        )}

        {step === 2 && (
          <section className="mt-8" aria-labelledby="s2">
            <h2 id="s2" className="text-2xl font-semibold">Review and pay</h2>
            <dl className="mt-4 divide-y divide-line rounded-2xl border border-line bg-paper text-sm">
              {[
                ["Check-in", `${format(a!, "EEE d MMM yyyy")}, from ${checkInTime}`],
                ["Check-out", `${format(b!, "EEE d MMM yyyy")}, by ${checkOutTime}`],
                ["Guests", `${adults} ${adults === 1 ? "adult" : "adults"}${children ? `, ${children} ${children === 1 ? "child" : "children"}` : ""}`],
                ["Name", form.fullName],
                ["Phone", form.phone],
                ...(form.email ? [["Email", form.email]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 p-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
              ))}
            </dl>
            {error && <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-red-50 p-4 text-danger">{error}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setStep(1)}>Back</button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={pay}>
                {busy ? <Loader2 className="animate-spin" size={18} aria-hidden /> : <Lock size={18} aria-hidden />}
                {busy ? "Opening payment…" : `Pay ${inr(total)}`}
              </button>
            </div>
            <p className="mt-3 text-sm text-muted">Your dates are held for 15 minutes once you press Pay. Payments are processed by Razorpay.</p>
          </section>
        )}
        {step < 2 && error && <p role="alert" className="mt-4 text-danger">{error}</p>}
      </div>

      {demo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="demo-title">
          <div className="w-full max-w-sm rounded-2xl bg-paper p-6">
            <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">DEMO MODE</p>
            <h2 id="demo-title" className="mt-3 text-2xl font-semibold">Demo payment</h2>
            <p className="mt-2 text-sm text-muted">No real money moves. This stands in for the Razorpay window.</p>
            <p className="mt-4 text-3xl font-semibold">{inr(demo.totalAmount)}</p>
            <div className="mt-6 flex gap-3">
              <button className="btn btn-ghost" onClick={() => demoPay(false)}>Cancel</button>
              <button className="btn btn-primary flex-1" autoFocus onClick={() => demoPay(true)}>Pay (demo)</button>
            </div>
          </div>
        </div>
      )}

      <aside className="h-fit rounded-3xl border border-line bg-paper p-5 lg:sticky lg:top-24" aria-label="Booking summary">
        <div className="relative aspect-[16/10] overflow-hidden rounded-xl"><CottagePhoto src={cottage.image} alt={cottage.name} sizes="340px" /></div>
        <h2 className="mt-4 text-xl font-semibold">{cottage.name}</h2>
        {nights > 0 ? (
          <dl className="mt-4 space-y-2 text-sm">
            <Row k={`${inr(cottage.price)} × ${nights} ${nights === 1 ? "night" : "nights"}`} v={inr(subtotal)} />
            <Row k={`GST (${gstRate}%)`} v={inr(tax)} />
            <div className="flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>Total</dt><dd>{inr(total)}</dd></div>
          </dl>
        ) : <p className="mt-2 text-sm text-muted">Select dates to see the price.</p>}
        <p className="mt-3 text-xs text-muted">{guestsTotal} {guestsTotal === 1 ? "guest" : "guests"}</p>
      </aside>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>;
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}
