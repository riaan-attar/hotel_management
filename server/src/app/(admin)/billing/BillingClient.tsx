"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { PageShell, StatCard, StatusPill, Modal, EmptyState, FilterBar, type PillTone } from "@/components/admin"

const db = createClient() as any
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })

type PStatus = "pending" | "partial" | "paid" | "refunded" | "failed"
const PS: Record<PStatus, { label: string; tone: PillTone }> = {
  pending: { label: "Pending", tone: "amber" },
  partial: { label: "Partial", tone: "blue" },
  paid: { label: "Paid", tone: "green" },
  refunded: { label: "Refunded", tone: "purple" },
  failed: { label: "Failed", tone: "red" },
}
const TABS = ["all", "pending", "partial", "paid", "refunded", "failed"] as const
const MODES = [
  { v: "cash", l: "Cash" }, { v: "card", l: "Card" }, { v: "upi", l: "UPI" },
  { v: "bank_transfer", l: "Bank transfer" }, { v: "razorpay", l: "Razorpay" }, { v: "complimentary", l: "Complimentary" },
]

function localISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-")
const round2 = (n: number) => Math.round(n * 100) / 100

const I = {
  search: <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>,
  plus: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 5v14M5 12h14" /></svg>,
  receipt: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2ZM9 8h6M9 12h6" /></svg>,
  cash: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="3" /></svg>,
  clock: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
}

export default function BillingClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const [rows, setRows] = useState<any[]>([])
  const [settings, setSettings] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<(typeof TABS)[number]>("all")
  const [q, setQ] = useState("")
  const [mobile, setMobile] = useState(false)

  // payment modal
  const [payInv, setPayInv] = useState<any>(null)
  const [pay, setPay] = useState({ amount: "", mode: "cash", txn: "", notes: "" })
  // invoice modal
  const [invOpen, setInvOpen] = useState(false)
  const [bookings, setBookings] = useState<any[]>([])
  const [inv, setInv] = useState({ booking_id: "", extras: "", discount: "", due_date: localISO(), notes: "" })
  const [bookingExtras, setBookingExtras] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const on = () => setMobile(window.innerWidth < 768)
    on()
    window.addEventListener("resize", on)
    return () => window.removeEventListener("resize", on)
  }, [])

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    const hid = profile.hotel_id
    const [i, s] = await Promise.all([
      db.from("invoices")
        .select("*, guest:guests(id, full_name), booking:bookings(booking_number, room:rooms(room_number))")
        .eq("hotel_id", hid).order("issued_at", { ascending: false }).limit(500),
      db.from("settings").select("*").eq("hotel_id", hid).maybeSingle(),
    ])
    if (i.error) { setLoadError(i.error.message); toast.error("Could not load invoices: " + i.error.message) }
    else { setLoadError(null); setRows(i.data || []) }
    if (s.error) toast.error("Could not load settings: " + s.error.message); else setSettings(s.data)
    setLoading(false)
  }, [profile?.hotel_id])

  useEffect(() => { load() }, [load])

  const totals = useMemo(() => {
    const live = rows.filter((r) => r.payment_status !== "refunded" && r.payment_status !== "failed")
    const billed = live.reduce((s, r) => s + Number(r.total_amount), 0)
    const collected = live.reduce((s, r) => s + Number(r.paid_amount), 0)
    return { billed, collected, outstanding: Math.max(billed - collected, 0) }
  }, [rows])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length }
    rows.forEach((r) => { c[r.payment_status] = (c[r.payment_status] || 0) + 1 })
    return c
  }, [rows])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return rows.filter((r) => {
      if (tab !== "all" && r.payment_status !== tab) return false
      if (!s) return true
      return (r.invoice_number || "").toLowerCase().includes(s) || (r.guest?.full_name || "").toLowerCase().includes(s) ||
        (r.booking?.booking_number || "").toLowerCase().includes(s)
    })
  }, [rows, tab, q])

  const balanceOf = (r: any) => Number(r.total_amount) - Number(r.paid_amount)
  const isOverdue = (r: any) => r.due_date && r.due_date < localISO() && balanceOf(r) > 0 && (r.payment_status === "pending" || r.payment_status === "partial")

  // ---------- record payment ----------
  function openPay(r: any) {
    setPayInv(r)
    setPay({ amount: String(round2(balanceOf(r))), mode: "cash", txn: "", notes: "" })
  }

  async function submitPayment() {
    if (!payInv || !profile?.hotel_id) return
    const amount = round2(Number(pay.amount))
    const balance = round2(balanceOf(payInv))
    if (!(amount > 0)) return toast.error("Enter an amount greater than zero")
    if (amount > balance) return toast.error(`Amount exceeds the balance of ${inr2.format(balance)}`)
    setSaving(true)
    const { error } = await db.from("payments").insert({
      hotel_id: profile.hotel_id,
      invoice_id: payInv.id,
      amount,
      payment_mode: pay.mode,
      transaction_id: pay.txn.trim() || null,
      notes: pay.notes.trim() || null,
      received_by: profile.id,
    })
    if (error) { setSaving(false); return toast.error("Could not record payment: " + error.message) }
    // No DB trigger updates the invoice on payment insert (only record_online_payment does), so mirror it here.
    const paid = round2(Number(payInv.paid_amount) + amount)
    const status: PStatus = paid >= Number(payInv.total_amount) ? "paid" : "partial"
    const { error: ue } = await db.from("invoices").update({ paid_amount: paid, payment_status: status }).eq("id", payInv.id).eq("hotel_id", profile.hotel_id)
    setSaving(false)
    if (ue) toast.error("Payment was saved but the invoice total was not updated: " + ue.message + ". Reopen the invoice to check it.")
    else toast.success(`Payment of ${inr2.format(amount)} recorded`)
    setPayInv(null)
    load()
  }

  // ---------- create invoice ----------
  async function openInvoice() {
    setInvOpen(true)
    setInv({ booking_id: "", extras: "", discount: "", due_date: localISO(), notes: "" })
    setBookingExtras(0)
    const hid = profile!.hotel_id
    const [b, existing] = await Promise.all([
      db.from("bookings").select("id, booking_number, guest_id, room_rate, total_nights, status, check_out_date, guest:guests(full_name), room:rooms(room_number)")
        .eq("hotel_id", hid).in("status", ["pending", "confirmed", "checked_in", "checked_out"]).order("check_in_date", { ascending: false }).limit(300),
      db.from("invoices").select("booking_id").eq("hotel_id", hid),
    ])
    if (b.error) toast.error("Could not load bookings: " + b.error.message)
    if (existing.error) toast.error("Could not load existing invoices: " + existing.error.message)
    const used = new Set((existing.data || []).map((x: any) => x.booking_id))
    setBookings((b.data || []).filter((x: any) => !used.has(x.id)))
  }

  const selBooking = bookings.find((b) => b.id === inv.booking_id)

  async function onPickBooking(id: string) {
    setInv((f) => ({ ...f, booking_id: id }))
    setBookingExtras(0)
    if (!id) return
    const { data, error } = await db.from("booking_extras").select("total_price").eq("booking_id", id)
    if (error) return toast.error("Could not load booking extras: " + error.message)
    setBookingExtras((data || []).reduce((s: number, x: any) => s + Number(x.total_price), 0))
  }

  const gst = Number(settings?.gst_rate ?? 0)
  const room = selBooking ? Number(selBooking.room_rate) * Number(selBooking.total_nights) : 0
  const extras = Number(inv.extras) || 0
  const discount = Number(inv.discount) || 0
  const subtotal = round2(room + bookingExtras + extras)
  const taxable = Math.max(subtotal - discount, 0)
  const tax = round2((taxable * gst) / 100)
  const total = round2(taxable + tax)

  async function submitInvoice() {
    if (!profile?.hotel_id || !selBooking) return toast.error("Select a booking to invoice")
    if (discount > subtotal) return toast.error("Discount cannot be more than the subtotal")
    setSaving(true)
    const prefix = settings?.invoice_prefix || "INV"
    let lastErr: any = null
    for (let i = 0; i < 3; i++) {
      const suffix = Date.now().toString(36).slice(-3).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase()
      const invoice_number = `${prefix}-${localISO().replace(/-/g, "").slice(2)}-${suffix}`
      const { error } = await db.from("invoices").insert({
        hotel_id: profile.hotel_id,
        booking_id: selBooking.id,
        guest_id: selBooking.guest_id,
        invoice_number,
        subtotal,
        tax_amount: tax,
        discount_amount: discount,
        total_amount: total,
        paid_amount: 0,
        payment_status: "pending",
        due_date: inv.due_date || null,
        notes: inv.notes.trim() || null,
        created_by: profile.id,
      })
      lastErr = error
      if (!error) { toast.success(`Invoice ${invoice_number} created`); break }
      if (error.code !== "23505") break
    }
    setSaving(false)
    if (lastErr) return toast.error("Could not create invoice: " + lastErr.message)
    setInvOpen(false)
    load()
  }

  const canCreate = can(ACTIONS.CREATE_INVOICE)

  const RowActions = ({ r }: { r: any }) => (
    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
      {canCreate && balanceOf(r) > 0 && (r.payment_status === "pending" || r.payment_status === "partial") && (
        <button className="btn btn-primary btn-sm" style={mobile ? { minHeight: 44 } : undefined} onClick={() => openPay(r)}>Record payment</button>
      )}
      <Link href={`/billing/${r.id}`} className="btn btn-secondary btn-sm" style={mobile ? { minHeight: 44 } : undefined}>View</Link>
    </div>
  )

  return (
    <PageShell
      title="Billing"
      subtitle={`${rows.length} invoices, with payments and balances due`}
      actions={canCreate ? <button className="btn btn-primary" onClick={openInvoice}>{I.plus} New invoice</button> : null}
    >
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "repeat(3,1fr)", gap: 12, marginBottom: 16 }}>
        <StatCard label="Total billed" value={inr.format(totals.billed)} icon={I.receipt} accent="var(--accent)" />
        <StatCard label="Collected" value={inr.format(totals.collected)} icon={I.cash} accent="var(--green)"
          sub={totals.billed ? `${Math.round((totals.collected / totals.billed) * 100)}% of billed` : undefined} />
        <StatCard label="Outstanding" value={inr.format(totals.outstanding)} icon={I.clock} accent="var(--amber)" sub={`${rows.filter(isOverdue).length} overdue`} />
      </div>

      <FilterBar>
        <div className="filter-tabs" style={{ maxWidth: "100%" }}>
          {TABS.map((t) => (
            <button key={t} className={"filter-tab" + (tab === t ? " active" : "")} onClick={() => setTab(t)}>
              {t === "all" ? "All" : PS[t].label}<span className="tab-count">{counts[t] || 0}</span>
            </button>
          ))}
        </div>
        <div className="search-wrap">
          {I.search}
          <input className="search-input" placeholder="Search invoice, guest or booking" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search invoices" />
        </div>
      </FilterBar>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 52 }} />)}
        </div>
      ) : loadError ? (
        <EmptyState title="Could not load invoices" description={loadError} action={<button className="btn btn-secondary" onClick={load}>Retry</button>} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={I.receipt} title={rows.length ? "No invoices match your filters" : "No invoices yet"}
          description={rows.length ? "Try another status or search term." : "Create an invoice from a booking."}
          action={!rows.length && canCreate ? <button className="btn btn-primary" onClick={openInvoice}>New invoice</button> : undefined} />
      ) : mobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filtered.map((r) => {
            const m = PS[r.payment_status as PStatus] || { label: r.payment_status, tone: "gray" as PillTone }
            return (
              <div key={r.id} className="panel" style={{ padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span className="mono" style={{ fontSize: 12, color: "var(--accent-light)" }}>{r.invoice_number}</span>
                  <StatusPill tone={m.tone}>{m.label}</StatusPill>
                </div>
                <div style={{ fontWeight: 600, marginTop: 6 }}>{r.guest?.full_name || "Unknown guest"}</div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12.5 }}>
                  <span style={{ color: "var(--text-muted)" }}>Total</span><span className="mono">{inr.format(Number(r.total_amount))}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                  <span style={{ color: "var(--text-muted)" }}>Balance</span>
                  <span className="mono" style={{ color: balanceOf(r) > 0 ? "var(--amber)" : "var(--green)" }}>{inr.format(balanceOf(r))}</span>
                </div>
                {isOverdue(r) && <div style={{ marginTop: 6 }}><StatusPill tone="red">Overdue since {fmtDate(r.due_date + "T00:00:00")}</StatusPill></div>}
                <div style={{ marginTop: 10 }}><RowActions r={r} /></div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="panel">
          <div className="table-wrapper">
            <table className="data-table">
              <thead><tr><th>Invoice</th><th>Guest</th><th>Booking</th><th>Issued</th><th>Due</th><th style={{ textAlign: "right" }}>Total</th><th style={{ textAlign: "right" }}>Paid</th><th style={{ textAlign: "right" }}>Balance</th><th>Status</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>
                {filtered.map((r) => {
                  const m = PS[r.payment_status as PStatus] || { label: r.payment_status, tone: "gray" as PillTone }
                  return (
                    <tr key={r.id}>
                      <td><Link href={`/billing/${r.id}`} className="mono" style={{ color: "var(--accent-light)", fontSize: 12 }}>{r.invoice_number}</Link></td>
                      <td>{r.guest?.full_name || "Unknown"}</td>
                      <td className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>{r.booking?.booking_number || "-"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDate(r.issued_at)}</td>
                      <td style={{ whiteSpace: "nowrap", color: isOverdue(r) ? "var(--red)" : undefined }}>{r.due_date ? fmtDate(r.due_date + "T00:00:00") : "-"}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{inr.format(Number(r.total_amount))}</td>
                      <td className="mono" style={{ textAlign: "right", color: "var(--green)" }}>{inr.format(Number(r.paid_amount))}</td>
                      <td className="mono" style={{ textAlign: "right", color: balanceOf(r) > 0 ? "var(--amber)" : "var(--text-muted)" }}>{inr.format(balanceOf(r))}</td>
                      <td><StatusPill tone={isOverdue(r) ? "red" : m.tone}>{isOverdue(r) ? "Overdue" : m.label}</StatusPill></td>
                      <td><RowActions r={r} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record payment */}
      <Modal
        open={!!payInv}
        onClose={() => setPayInv(null)}
        title="Record payment"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setPayInv(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={saving} onClick={submitPayment}>{saving ? "Saving..." : "Record payment"}</button>
          </>
        }
      >
        {payInv && (
          <div style={{ display: "grid", gap: 14 }}>
            <div className="panel" style={{ padding: 12, fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span className="mono" style={{ color: "var(--accent-light)" }}>{payInv.invoice_number}</span><span>{payInv.guest?.full_name}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, color: "var(--text-muted)" }}>
                <span>Total {inr2.format(Number(payInv.total_amount))}</span><span>Paid {inr2.format(Number(payInv.paid_amount))}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontWeight: 600 }}>
                <span>Balance due</span><span className="mono" style={{ color: "var(--amber)" }}>{inr2.format(balanceOf(payInv))}</span>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pm-amt">Amount (INR)</label>
              <input id="pm-amt" type="number" min={0} step="0.01" className="form-input" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pm-mode">Payment mode</label>
              <select id="pm-mode" className="form-select" value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value })}>
                {MODES.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
              </select>
            </div>
            {pay.mode !== "cash" && pay.mode !== "complimentary" && (
              <div className="form-group">
                <label className="form-label" htmlFor="pm-txn">Transaction ID</label>
                <input id="pm-txn" className="form-input" value={pay.txn} onChange={(e) => setPay({ ...pay, txn: e.target.value })} />
              </div>
            )}
            <div className="form-group">
              <label className="form-label" htmlFor="pm-nt">Notes</label>
              <input id="pm-nt" className="form-input" value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} />
            </div>
          </div>
        )}
      </Modal>

      {/* Create invoice */}
      <Modal
        open={invOpen}
        onClose={() => setInvOpen(false)}
        title="New invoice"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setInvOpen(false)}>Cancel</button>
            <button className="btn btn-primary" disabled={saving || !selBooking} onClick={submitInvoice}>{saving ? "Saving..." : "Create invoice"}</button>
          </>
        }
      >
        <div style={{ display: "grid", gap: 14 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="iv-bk">Booking (without an invoice)</label>
            <select id="iv-bk" className="form-select" value={inv.booking_id} onChange={(e) => onPickBooking(e.target.value)}>
              <option value="">Select booking</option>
              {bookings.map((b) => <option key={b.id} value={b.id}>{b.booking_number} - {b.guest?.full_name} - Room {b.room?.room_number}</option>)}
            </select>
            {bookings.length === 0 && <span style={{ fontSize: 12, color: "var(--text-muted)" }}>All bookings already have invoices.</span>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="iv-ex">Additional charges</label>
              <input id="iv-ex" type="number" min={0} className="form-input" value={inv.extras} onChange={(e) => setInv({ ...inv, extras: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="iv-di">Discount</label>
              <input id="iv-di" type="number" min={0} className="form-input" value={inv.discount} onChange={(e) => setInv({ ...inv, discount: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="iv-due">Due date</label>
            <input id="iv-due" type="date" className="form-input" value={inv.due_date} onChange={(e) => setInv({ ...inv, due_date: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="iv-nt">Notes</label>
            <input id="iv-nt" className="form-input" value={inv.notes} onChange={(e) => setInv({ ...inv, notes: e.target.value })} />
          </div>
          <div className="panel" style={{ padding: 12, fontSize: 13, display: "grid", gap: 6 }}>
            {selBooking && <Row l={`Room (${selBooking.total_nights} nights x ${inr.format(Number(selBooking.room_rate))})`} v={inr2.format(room)} />}
            {bookingExtras > 0 && <Row l="Booking extras" v={inr2.format(bookingExtras)} />}
            {extras > 0 && <Row l="Additional charges" v={inr2.format(extras)} />}
            {discount > 0 && <Row l="Discount" v={"-" + inr2.format(discount)} />}
            <Row l={`GST (${gst}%)`} v={inr2.format(tax)} />
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}><Row l="Total" v={inr2.format(total)} bold /></div>
          </div>
        </div>
      </Modal>
    </PageShell>
  )
}

function Row({ l, v, bold }: { l: string; v: string; bold?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: bold ? 600 : 400, color: bold ? "var(--text-primary)" : "var(--text-secondary)" }}>
      <span>{l}</span><span className="mono">{v}</span>
    </div>
  )
}
