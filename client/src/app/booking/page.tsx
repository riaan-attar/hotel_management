import type { Metadata } from "next";
import { BookingStatus } from "@/components/BookingStatus";

export const metadata: Metadata = { title: "Find my booking" };

export default async function BookingPage({ searchParams }: { searchParams: Promise<{ number?: string; phone?: string; new?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <BookingStatus initialNumber={sp.number} initialPhone={sp.phone} justBooked={sp.new === "1"} />
    </div>
  );
}
