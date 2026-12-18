/* Shared booking / billing helpers for the calendar and front desk modules. */

export const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })

const p2 = (n: number) => String(n).padStart(2, "0")
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}
export function parseYmd(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}
export function addDays(s: string, n: number): string {
  const d = parseYmd(s)
  d.setDate(d.getDate() + n)
  return ymd(d)
}
export function nightsBetween(a: string, b: string): number {
  const ms = parseYmd(b).getTime() - parseYmd(a).getTime()
  return Math.round(ms / 86400000)
}
export function todayStr(): string {
  return ymd(new Date())
}
export function fmtDate(s: string | null | undefined): string {
  if (!s) return "-"
  return parseYmd(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
}
export function fmtDateLong(s: string | null | undefined): string {
  if (!s) return "-"
  return parseYmd(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
}
export function initials(name?: string | null): string {
  return (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?"
}

export function friendlyBookingError(err: any): string {
  const msg = String(err?.message || err?.details || "")
  if (err?.code === "23P01" || /bookings_no_overlap|exclusion|conflicting key/i.test(msg)) {
    return "Room is not available for these dates"
  }
  return msg || "The request failed. Try again."
}

export function generateBookingNumber(prefix?: string | null): string {
  const d = new Date()
  const stamp = `${String(d.getFullYear()).slice(2)}${p2(d.getMonth() + 1)}${p2(d.getDate())}`
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase()
  return `${prefix || "BKG"}-${stamp}-${rand}`
}

export async function fetchSettings(db: any, hotelId: string) {
  const { data, error } = await db.from("settings").select("gst_rate, invoice_prefix, booking_prefix").eq("hotel_id", hotelId).maybeSingle()
  if (error) console.error("settings load failed", error)
  return {
    gst_rate: Number(data?.gst_rate ?? 12),
    invoice_prefix: (data?.invoice_prefix as string) || "INV",
    booking_prefix: (data?.booking_prefix as string) || "BKG",
  }
}

/** True when another active booking overlaps [checkIn, checkOut) for this room. */
export async function hasOverlap(db: any, roomId: string, checkIn: string, checkOut: string, excludeId?: string): Promise<boolean> {
  let q = db
    .from("bookings")
    .select("id")
    .eq("room_id", roomId)
    .in("status", ["pending", "confirmed", "checked_in"])
    .lt("check_in_date", checkOut)
    .gt("check_out_date", checkIn)
  if (excludeId) q = q.neq("id", excludeId)
  const { data, error } = await q.limit(1)
  if (error) throw error
  return (data?.length ?? 0) > 0
}

export interface BookingLite {
  id: string
  guest_id: string
  room_rate: number
  total_nights: number
}

/** Returns the invoice for a booking, creating it (GST from settings) when missing. */
export async function ensureInvoice(db: any, hotelId: string, userId: string | undefined, booking: BookingLite) {
  const { data: existing, error: exErr } = await db
    .from("invoices")
    .select("id, invoice_number, total_amount, paid_amount, balance_amount, payment_status")
    .eq("booking_id", booking.id)
    .order("created_at", { ascending: true })
    .limit(1)
  if (exErr) throw exErr
  if (existing && existing[0]) return existing[0]

  const s = await fetchSettings(db, hotelId)
  const subtotal = Number(booking.room_rate) * Number(booking.total_nights)
  const tax = Math.round(subtotal * s.gst_rate) / 100
  const d = new Date()
  const stamp = `${String(d.getFullYear()).slice(2)}${p2(d.getMonth() + 1)}${p2(d.getDate())}`
  const number = `${s.invoice_prefix}-${stamp}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  const { data, error } = await db
    .from("invoices")
    .insert({
      hotel_id: hotelId,
      booking_id: booking.id,
      guest_id: booking.guest_id,
      invoice_number: number,
      subtotal,
      tax_amount: tax,
      total_amount: subtotal + tax,
      payment_status: "pending",
      due_date: todayStr(),
      created_by: userId ?? null,
    })
    .select("id, invoice_number, total_amount, paid_amount, balance_amount, payment_status")
    .single()
  if (error) throw error
  return data
}

/** Inserts a payment and mirrors paid_amount / payment_status onto the invoice (no DB trigger does this). */
export async function recordPayment(
  db: any,
  hotelId: string,
  userId: string | undefined,
  invoice: { id: string; total_amount: number; paid_amount: number },
  amount: number,
  mode: string,
  notes?: string,
) {
  const { error: pErr } = await db.from("payments").insert({
    hotel_id: hotelId,
    invoice_id: invoice.id,
    amount,
    payment_mode: mode,
    received_by: userId ?? null,
    notes: notes || null,
  })
  if (pErr) throw pErr
  const paid = Number(invoice.paid_amount || 0) + amount
  const status = paid >= Number(invoice.total_amount) ? "paid" : "partial"
  const { error: iErr } = await db.from("invoices").update({ paid_amount: paid, payment_status: status }).eq("id", invoice.id)
  if (iErr) throw iErr
}

export async function checkInBooking(db: any, booking: { id: string; room_id: string }) {
  const { error } = await db
    .from("bookings")
    .update({ status: "checked_in", actual_check_in: new Date().toISOString() })
    .eq("id", booking.id)
  if (error) throw error
  const { error: rErr } = await db.from("rooms").update({ status: "occupied" }).eq("id", booking.room_id)
  if (rErr) throw rErr
}

/** Room status is NOT touched: the 006 trigger sets 'cleaning' and creates the housekeeping task. */
export async function checkOutBooking(db: any, bookingId: string) {
  const { error } = await db
    .from("bookings")
    .update({ status: "checked_out", actual_check_out: new Date().toISOString() })
    .eq("id", bookingId)
  if (error) throw error
}

export const PAYMENT_MODES = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "upi", label: "UPI" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "complimentary", label: "Complimentary" },
]
