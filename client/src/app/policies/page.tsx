import type { Metadata } from "next";
import Link from "next/link";
import { getHotel } from "@/lib/data";

export const metadata: Metadata = { title: "Policies" };

export default async function Policies() {
  const hotel = await getHotel();
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-semibold">Policies</h1>
      <div className="mt-8 space-y-8 leading-relaxed">
        <section><h2 className="text-2xl font-semibold">Check-in and check-out</h2>
          <p className="mt-2 text-muted">Check-in is from {hotel?.check_in_time?.slice(0, 5) ?? "14:00"}. Check-out is by {hotel?.check_out_time?.slice(0, 5) ?? "11:00"}. Please carry a government photo ID for every adult.</p></section>
        <section><h2 className="text-2xl font-semibold">Payment</h2>
          <p className="mt-2 text-muted">The full amount, including GST, is paid online when you book. Dates are held for 15 minutes while you pay; unpaid holds are released automatically.</p></section>
        <section><h2 className="text-2xl font-semibold">Changes and cancellations</h2>
          <p className="mt-2 text-muted">To change or cancel a booking, call {hotel?.phone ?? "us"} with your booking number. Refund terms are set by the property owner. See also our <Link href="/terms" className="text-clay underline underline-offset-4">terms</Link> and <Link href="/privacy" className="text-clay underline underline-offset-4">privacy</Link> pages.</p></section>
      </div>
    </div>
  );
}
