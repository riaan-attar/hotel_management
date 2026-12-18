import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCottage, getHotel } from "@/lib/data";
import { BookingFlow } from "@/components/BookingFlow";

export const metadata: Metadata = { title: "Book your stay" };

type SP = Promise<{ cottage?: string; in?: string; out?: string; adults?: string; children?: string }>;

export default async function BookPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  if (!sp.cottage) redirect("/cottages");
  const [cottage, hotel] = await Promise.all([getCottage(sp.cottage), getHotel()]);
  if (!cottage) notFound();
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-semibold">Book {cottage.name}</h1>
      <div className="surface-light mt-8 rounded-[2rem] bg-cream p-5 sm:p-8">
      <BookingFlow
        cottage={{ id: cottage.id, slug: cottage.slug, name: cottage.name, price: cottage.price_per_night, max: cottage.max_occupancy, image: cottage.images[0] }}
        gstRate={Number(hotel?.gst_rate ?? 12)}
        checkInTime={hotel?.check_in_time?.slice(0, 5) ?? "14:00"}
        checkOutTime={hotel?.check_out_time?.slice(0, 5) ?? "11:00"}
        initial={{ in: sp.in, out: sp.out, adults: Number(sp.adults) || 2, children: Number(sp.children) || 0 }}
      />
      </div>
    </div>
  );
}
