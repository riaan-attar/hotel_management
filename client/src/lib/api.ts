import { API_BASE } from "./supabase";

export type BookingInput = {
  roomId: string; checkIn: string; checkOut: string; adults: number; children: number;
  fullName: string; phone: string; email: string; specialRequests: string;
};

export type BookingCreated = {
  bookingNumber: string; invoiceId: string; holdExpiresAt: string; totalAmount: number;
  orderId: string; amountPaise: number; keyId: string;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json" } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Something went wrong. Please try again.");
  return body as T;
}

export const createBooking = (input: BookingInput) =>
  call<BookingCreated>("/api/public/bookings", { method: "POST", body: JSON.stringify(input) });

export const verifyPayment = (p: { invoiceId: string; orderId: string; paymentId: string; signature: string }) =>
  call<{ ok: true }>("/api/public/payments/verify", { method: "POST", body: JSON.stringify(p) });

export type BookingLookup = {
  bookingNumber: string; status: string; checkIn: string; checkOut: string; adults: number; children: number;
  nights: number; guestName: string; cottage: string; total: number | null; paid: number; paymentStatus: string;
};

export const lookupBooking = (number: string, phone: string) =>
  call<BookingLookup>(`/api/public/bookings?number=${encodeURIComponent(number)}&phone=${encodeURIComponent(phone)}`);
