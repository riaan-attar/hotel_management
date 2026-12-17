import { NextRequest } from "next/server";
import Razorpay from "razorpay";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { json, preflight } from "@/lib/public/cors";

export const runtime = "nodejs";

const schema = z.object({
  roomId: z.string().uuid(),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adults: z.number().int().min(1).max(20),
  children: z.number().int().min(0).max(20),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{8,15}$/),
  email: z.string().trim().email().max(120).or(z.literal("")),
  specialRequests: z.string().trim().max(500).optional().default(""),
});

const ERRORS: Record<string, [number, string]> = {
  dates_unavailable: [409, "Those dates were just taken. Please pick different dates."],
  invalid_dates: [400, "Check the dates you selected."],
  invalid_guests: [400, "At least one adult is required."],
  too_many_guests: [400, "That's more guests than this cottage sleeps."],
  cottage_not_found: [404, "Cottage not found."],
};

export function OPTIONS(req: NextRequest) {
  return preflight(req.headers.get("origin"));
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return json(origin, { error: "Please check the form and try again." }, 400);
  }
  const d = parsed.data;
  const hotelId = process.env.NEXT_PUBLIC_HOTEL_ID!;

  const { data, error } = await (adminClient as any).rpc("create_web_booking", {
    p_hotel_id: hotelId,
    p_room_id: d.roomId,
    p_check_in: d.checkIn,
    p_check_out: d.checkOut,
    p_adults: d.adults,
    p_children: d.children,
    p_full_name: d.fullName,
    p_phone: d.phone,
    p_email: d.email,
    p_special_requests: d.specialRequests,
  });

  if (error) {
    const key = Object.keys(ERRORS).find((k) => error.message?.includes(k));
    if (key) return json(origin, { error: ERRORS[key][1] }, ERRORS[key][0]);
    console.error("create_web_booking failed", error);
    return json(origin, { error: "Could not create the booking." }, 500);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (process.env.PAYMENT_MODE === "demo") {
    return json(origin, {
      bookingNumber: row.booking_number,
      invoiceId: row.invoice_id,
      holdExpiresAt: row.hold_expires_at,
      totalAmount: Number(row.total_amount),
      orderId: `demo_order_${row.booking_id}`,
      amountPaise: Math.round(Number(row.total_amount) * 100),
      keyId: "demo",
    });
  }

  const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });

  try {
    const order = await razorpay.orders.create({
      amount: Math.round(Number(row.total_amount) * 100),
      currency: "INR",
      receipt: row.booking_number,
      notes: { invoice_id: row.invoice_id, booking_id: row.booking_id },
    });
    return json(origin, {
      bookingNumber: row.booking_number,
      invoiceId: row.invoice_id,
      holdExpiresAt: row.hold_expires_at,
      totalAmount: Number(row.total_amount),
      orderId: order.id,
      amountPaise: order.amount,
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (e) {
    console.error("razorpay order failed", e);
    await adminClient.from("bookings").update({ status: "cancelled" }).eq("id", row.booking_id);
    return json(origin, { error: "Payment could not be started. Please try again." }, 502);
  }
}

// Look up a booking by number + phone (last 4 digits are not enough; full phone required).
export async function GET(req: NextRequest) {
  const origin = req.headers.get("origin");
  const number = req.nextUrl.searchParams.get("number") ?? "";
  const phone = (req.nextUrl.searchParams.get("phone") ?? "").replace(/\D/g, "");
  if (!number || phone.length < 8) return json(origin, { error: "Booking number and phone are required." }, 400);

  const { data } = await adminClient
    .from("bookings")
    .select(
      "booking_number, status, check_in_date, check_out_date, num_adults, num_children, room_rate, total_nights, guest:guests(full_name, phone), room:rooms(name, room_number), invoice:invoices(total_amount, paid_amount, payment_status)"
    )
    .eq("hotel_id", process.env.NEXT_PUBLIC_HOTEL_ID!)
    .eq("booking_number", number)
    .maybeSingle();

  const b = data as any;
  const guestPhone = String(b?.guest?.phone ?? "").replace(/\D/g, "");
  if (!b || !guestPhone || !(guestPhone.endsWith(phone) || phone.endsWith(guestPhone))) {
    return json(origin, { error: "No booking found for those details." }, 404);
  }
  const inv = Array.isArray(b.invoice) ? b.invoice[0] : b.invoice;
  return json(origin, {
    bookingNumber: b.booking_number,
    status: b.status,
    checkIn: b.check_in_date,
    checkOut: b.check_out_date,
    adults: b.num_adults,
    children: b.num_children,
    nights: b.total_nights,
    guestName: b.guest?.full_name,
    cottage: b.room?.name ?? `Cottage ${b.room?.room_number}`,
    total: inv?.total_amount ?? null,
    paid: inv?.paid_amount ?? 0,
    paymentStatus: inv?.payment_status ?? "pending",
  });
}
