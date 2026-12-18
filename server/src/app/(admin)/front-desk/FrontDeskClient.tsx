"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { PageShell, Panel, StatCard, StatusPill, Modal, EmptyState } from "@/components/admin"
import { BookingFormModal, type RoomOption } from "@/components/front-desk/BookingFormModal"
import {
  PAYMENT_MODES, checkInBooking, checkOutBooking, ensureInvoice, fmtDate, friendlyBookingError, initials, inr, recordPayment, todayStr,
} from "@/components/front-desk/ops"

interface Row {
  id: string
  booking_number: string
  guest_id: string
  room_id: string
  check_in_date: string
  check_out_date: string
  status: string
  room_rate: number
  total_nights: number
  source: string | null
  special_requests: string | null
  guest: { full_name: string; phone: string | null } | null
  room: { room_number: string } | null
}
interface Inv { id: string; booking_id: string; total_amount: number; paid_amount: number; balance_amount: number }
interface Note { id: string; body: string; is_pinned: boolean; created_at: string; author_id: string | null; author?: { full_name: string } | null }

type Tab = "arrivals" | "inhouse" | "departures"

const icon = (d: string) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

export default function FrontDeskClient() {
  const { profile } = useAuth()
  const db = createClient() as any
  const today = todayStr()

  const [arrivals, setArrivals] = useState<Row[]>([])
  const [inhouse, setInhouse] = useState<Row[]>([])
  const [invoices, setInvoices] = useState<Record<string, Inv>>({})
  const [vips, setVips] = useState<Set<string>>(new Set())
  const [freeRooms, setFreeRooms] = useState<RoomOption[]>([])
  const [roomCount, setRoomCount] = useState({ available: 0 })
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>("arrivals")
  const [search, setSearch] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)
  const [walkIn, setWalkIn] = useState(false)
  const [pay, setPay] = useState<{ row: Row; checkout: boolean } | null>(null)
  const [payAmount, setPayAmount] = useState("")
  const [payMode, setPayMode] = useState("cash")
  const [paying, setPaying] = useState(false)

  const [notes, setNotes] = useState<Note[]>([])
  const [notesError, setNotesError] = useState(false)
  const [noteBody, setNoteBody] = useState("")

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    const sel = "id, booking_number, guest_id, room_id, check_in_date, check_out_date, status, room_rate, total_nights, source, special_requests, guest:guests(full_name, phone), room:rooms(room_number)"
    const [aRes, hRes, rRes] = await Promise.all([
      db.from("bookings").select(sel).eq("check_in_date", today).in("status", ["pending", "confirmed"]).order("created_at"),
      db.from("bookings").select(sel).eq("status", "checked_in").order("check_out_date"),
      db.from("rooms").select("id, room_number, floor, status, price_override, room_type:room_types(name, base_price)").eq("is_active", true).eq("status", "available").order("room_number"),
    ])
    if (aRes.error) toast.error("Failed to load arrivals: " + aRes.error.message)
    if (hRes.error) toast.error("Failed to load in-house guests: " + hRes.error.message)
    if (rRes.error) toast.error("Failed to load rooms: " + rRes.error.message)
    const a = (aRes.data || []) as Row[]
    const h = (hRes.data || []) as Row[]
    setArrivals(a)
    setInhouse(h)
    const free = (rRes.data || []) as RoomOption[]
    setFreeRooms(free)
    setRoomCount({ available: free.length })

    const ids = [...a, ...h].map((b) => b.id)
    if (ids.length) {
      const { data, error } = await db.from("invoices").select("id, booking_id, total_amount, paid_amount, balance_amount").in("booking_id", ids)
      if (error) toast.error("Failed to load invoices: " + error.message)
      const m: Record<string, Inv> = {}
      ;(data || []).forEach((i: Inv) => { m[i.booking_id] = i })
      setInvoices(m)
    } else setInvoices({})

    // Optional (006): VIP flag, isolated.
    try {
      const guestIds = Array.from(new Set([...a, ...h].map((b) => b.guest_id)))
      if (guestIds.length) {
        const { data, error } = await db.from("guests").select("id").in("id", guestIds).eq("is_vip", true)
        if (!error) setVips(new Set((data || []).map((g: any) => g.id)))
      }
    } catch { /* column not live yet */ }

    // Optional (006): shift notes, isolated.
    try {
      const { data, error } = await db
        .from("shift_notes")
        .select("id, body, is_pinned, created_at, author_id, author:profiles(full_name)")
        .order("is_pinned", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(50)
      if (error) { setNotesError(true) } else { setNotesError(false); setNotes(data || []) }
    } catch { setNotesError(true) }
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.hotel_id, today])

  useEffect(() => {
    load()
    const t = setInterval(load, 60000)
    return () => clearInterval(t)
  }, [load])

  const balanceOf = (b: Row) => {
    const inv = invoices[b.id]
    return inv ? Number(inv.balance_amount) : Number(b.room_rate) * Number(b.total_nights)
  }

  const departures = useMemo(() => inhouse.filter((b) => b.check_out_date <= today), [inhouse, today])
  const overdue = departures.filter((b) => b.check_out_date < today).length
  const pendingDues = useMemo(() => inhouse.reduce((s, b) => s + Math.max(0, balanceOf(b)), 0), [inhouse, invoices]) // eslint-disable-line react-hooks/exhaustive-deps

  const q = search.trim().toLowerCase()
  const match = (b: Row) =>
    !q || [b.guest?.full_name, b.guest?.phone, b.room?.room_number, b.booking_number].some((v) => (v || "").toLowerCase().includes(q))
  const lists: Record<Tab, Row[]> = { arrivals, inhouse, departures }
  const visible = lists[tab].filter(match)

  async function doCheckIn(b: Row) {
    setBusyId(b.id)
    try {
      await checkInBooking(db, b)
      toast.success(`${b.guest?.full_name || "Guest"} checked in to ${b.room?.room_number}`)
      await load()
    } catch (e: any) { toast.error(friendlyBookingError(e)) } finally { setBusyId(null) }
  }

  async function doCheckOut(b: Row) {
    if (balanceOf(b) > 0.009) { openPay(b, true); return }
    setBusyId(b.id)
    try {
      await checkOutBooking(db, b.id)
      toast.success("Guest checked out")
      await load()
    } catch (e: any) { toast.error(friendlyBookingError(e)) } finally { setBusyId(null) }
  }

  function openPay(b: Row, checkout: boolean) {
    setPay({ row: b, checkout })
    setPayAmount(String(Math.max(0, balanceOf(b))))
    setPayMode("cash")
  }

  async function submitPay(skipPayment = false) {
    if (!pay || !profile?.hotel_id) return
    const { row, checkout } = pay
    const amount = Number(payAmount)
    if (!skipPayment && (!(amount > 0) || amount > balanceOf(row) + 0.009)) return toast.error("Enter an amount up to the balance due")
    setPaying(true)
    try {
      if (!skipPayment) {
        const inv = await ensureInvoice(db, profile.hotel_id, profile.id, { id: row.id, guest_id: row.guest_id, room_rate: row.room_rate, total_nights: row.total_nights })
        await recordPayment(db, profile.hotel_id, profile.id, inv, amount, payMode)
        toast.success(`Payment of ${inr.format(amount)} recorded`)
      }
      if (checkout) {
        await checkOutBooking(db, row.id)
        toast.success("Guest checked out")
      }
      setPay(null)
      await load()
    } catch (e: any) {
      toast.error(e?.message || "Payment failed")
    } finally { setPaying(false) }
  }

  async function addNote() {
    const body = noteBody.trim()
    if (!body || !profile?.hotel_id) return
    const { error } = await db.from("shift_notes").insert({ hotel_id: profile.hotel_id, author_id: profile.id, body, is_pinned: false })
    if (error) return toast.error("Could not save note: " + error.message)
    setNoteBody("")
    load()
  }
  async function togglePin(n: Note) {
    const { error } = await db.from("shift_notes").update({ is_pinned: !n.is_pinned }).eq("id", n.id)
    if (error) return toast.error(error.message)
    load()
  }
  async function deleteNote(n: Note) {
    const { error } = await db.from("shift_notes").delete().eq("id", n.id)
    if (error) return toast.error(error.message)
    load()
  }

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "arrivals", label: "Arrivals", count: arrivals.length },
    { id: "inhouse", label: "In-house", count: inhouse.length },
    { id: "departures", label: "Departures", count: departures.length },
  ]

  return (
    <PageShell
      title="Front desk"
      subtitle={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      actions={<button className="btn btn-primary" style={{ minHeight: 40 }} onClick={() => setWalkIn(true)}>Walk-in booking</button>}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginBottom: 16 }}>
        <StatCard label="Arrivals today" value={arrivals.length} accent="var(--blue)" icon={icon("M5 12h14M13 6l6 6-6 6")} />
        <StatCard label="In-house" value={inhouse.length} accent="var(--green)" icon={icon("M3 11l9-8 9 8v10H3z")} />
        <StatCard label="Departures today" value={departures.length} accent="var(--amber)" sub={overdue ? `${overdue} overdue` : undefined} icon={icon("M19 12H5M11 18l-6-6 6-6")} />
        <StatCard label="Rooms available" value={roomCount.available} accent="var(--purple)" icon={icon("M3 7h18v10H3zM3 12h18")} />
        <StatCard label="Pending dues" value={inr.format(pendingDues)} accent="var(--red)" sub="In-house guests" icon={icon("M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6")} />
      </div>

      <div className="fd-grid" style={{ display: "grid", gap: 16, alignItems: "start" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
            <div className="filter-tabs" role="tablist" aria-label="Front desk lists">
              {tabs.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} className={"filter-tab" + (tab === t.id ? " active" : "")} onClick={() => setTab(t.id)} style={{ minHeight: 36 }}>
                  {t.label} <span className="tab-count">{t.count}</span>
                </button>
              ))}
            </div>
            <div className="search-wrap" style={{ flex: 1, minWidth: 200 }}>
              <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>
              <input className="search-input" placeholder="Search guest, phone, room, booking #" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} style={{ minHeight: 40 }} />
            </div>
          </div>

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 74 }} />)}</div>
          ) : visible.length === 0 ? (
            <div className="panel">
              <EmptyState
                title={q ? "No matches" : tab === "arrivals" ? "No arrivals pending today" : tab === "inhouse" ? "No guests in-house" : "No departures due"}
                description={q ? "Try a different search term." : "Nothing to action here right now."}
              />
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {visible.map((b) => {
                const bal = balanceOf(b)
                const late = b.status === "checked_in" && b.check_out_date < today
                const busy = busyId === b.id
                return (
                  <div key={b.id} className="panel" style={{ padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", borderColor: late ? "var(--red-border)" : undefined }}>
                    <div style={{ display: "flex", gap: 10, alignItems: "center", flex: "1 1 220px", minWidth: 0 }}>
                      <span className="avatar avatar-lg" style={{ background: "var(--accent-glow, rgba(108,92,231,0.18))", color: "var(--accent-light)" }}>{initials(b.guest?.full_name)}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>{b.guest?.full_name || "Guest"}</span>
                          {vips.has(b.guest_id) && <StatusPill tone="purple">VIP</StatusPill>}
                          {late && <StatusPill tone="red">Overdue</StatusPill>}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{b.guest?.phone || "No phone"} &middot; <span className="mono">{b.booking_number}</span></div>
                      </div>
                    </div>
                    <div style={{ flex: "0 0 auto", minWidth: 70 }}>
                      <div style={{ fontSize: 10.5, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Room</div>
                      <div className="mono" style={{ fontWeight: 600 }}>{b.room?.room_number || "-"}</div>
                    </div>
                    <div style={{ flex: "0 0 auto", minWidth: 120 }}>
                      <div style={{ fontSize: 10.5, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Stay</div>
                      <div style={{ fontSize: 13 }}>{fmtDate(b.check_in_date)} - {fmtDate(b.check_out_date)} <span style={{ color: "var(--text-muted)" }}>({b.total_nights}n)</span></div>
                    </div>
                    <div style={{ flex: "0 0 auto", minWidth: 90 }}>
                      <div style={{ fontSize: 10.5, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Balance</div>
                      <div className="mono" style={{ fontWeight: 600, color: bal > 0 ? "var(--amber)" : "var(--green)" }}>{inr.format(Math.max(0, bal))}</div>
                    </div>
                    <div style={{ flex: "0 0 auto", minWidth: 70 }}>
                      <div style={{ fontSize: 10.5, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>Source</div>
                      <div style={{ fontSize: 13, textTransform: "capitalize" }}>{(b.source || "direct").replace("_", " ")}</div>
                    </div>
                    {b.special_requests && (
                      <div style={{ flex: "1 1 100%", fontSize: 12, color: "var(--text-secondary)", background: "rgba(255,255,255,0.03)", borderRadius: 8, padding: "6px 10px" }}>
                        <strong style={{ color: "var(--text-muted)", fontWeight: 600 }}>Request: </strong>{b.special_requests}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginLeft: "auto" }}>
                      {bal > 0 && b.status === "checked_in" && (
                        <button className="btn btn-secondary btn-sm" style={{ minHeight: 40 }} disabled={busy} onClick={() => openPay(b, false)}>Collect payment</button>
                      )}
                      {tab === "arrivals" && <button className="btn btn-primary btn-sm" style={{ minHeight: 40 }} disabled={busy} onClick={() => doCheckIn(b)}>{busy ? "..." : "Check in"}</button>}
                      {b.status === "checked_in" && tab !== "arrivals" && <button className="btn btn-primary btn-sm" style={{ minHeight: 40 }} disabled={busy} onClick={() => doCheckOut(b)}>{busy ? "..." : "Check out"}</button>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <Panel title="Shift handover notes" subtitle="Visible to all front desk staff">
          {notesError ? (
            <EmptyState title="Notes unavailable" description="Shift notes are not set up yet. They will appear once the latest database update is applied." />
          ) : (
            <>
              <div className="form-group" style={{ marginBottom: 12 }}>
                <label className="form-label" htmlFor="fd-note">New note</label>
                <textarea id="fd-note" className="form-textarea" style={{ minHeight: 64 }} placeholder="Late arrival in 204, VIP needs airport pickup..." value={noteBody} onChange={(e) => setNoteBody(e.target.value)} />
                <button className="btn btn-primary btn-sm" style={{ alignSelf: "flex-end", minHeight: 36 }} disabled={!noteBody.trim()} onClick={addNote}>Add note</button>
              </div>
              {notes.length === 0 ? (
                <div style={{ fontSize: 13, color: "var(--text-muted)", textAlign: "center", padding: "12px 0" }}>No notes yet.</div>
              ) : (
                <div style={{ display: "grid", gap: 8, maxHeight: 420, overflowY: "auto" }}>
                  {notes.map((n) => (
                    <div key={n.id} style={{ border: "1px solid " + (n.is_pinned ? "var(--amber-border)" : "var(--border)"), background: n.is_pinned ? "var(--amber-bg)" : "rgba(255,255,255,0.03)", borderRadius: 10, padding: "10px 12px" }}>
                      <div style={{ fontSize: 13, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{n.body}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: 11, color: "var(--text-muted)" }}>
                        <span style={{ flex: 1 }}>{n.author?.full_name || "Staff"} &middot; {new Date(n.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                        <button className="btn btn-ghost btn-sm" onClick={() => togglePin(n)} aria-label={n.is_pinned ? "Unpin note" : "Pin note"} style={{ minHeight: 32 }}>{n.is_pinned ? "Unpin" : "Pin"}</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => deleteNote(n)} aria-label="Delete note" style={{ minHeight: 32, color: "var(--red)" }}>Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Panel>
      </div>

      <style>{`.fd-grid{grid-template-columns:1fr}@media(min-width:1100px){.fd-grid{grid-template-columns:minmax(0,1fr) 340px}}`}</style>

      <BookingFormModal open={walkIn} onClose={() => setWalkIn(false)} rooms={freeRooms} source="walk_in" title="Walk-in booking" onCreated={load} />

      {pay && (
        <Modal
          open
          onClose={() => !paying && setPay(null)}
          title={pay.checkout ? `Check out ${pay.row.guest?.full_name || "guest"}` : "Collect payment"}
          footer={
            <>
              {pay.checkout && <button className="btn btn-ghost" disabled={paying} onClick={() => { if (window.confirm("Check out without collecting the balance?")) submitPay(true) }}>Check out, leave due</button>}
              <button className="btn btn-secondary" disabled={paying} onClick={() => setPay(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={paying} onClick={() => submitPay(false)}>{paying ? "Saving..." : pay.checkout ? "Collect and check out" : "Record payment"}</button>
            </>
          }
        >
          <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 14 }}>
            Room <span className="mono">{pay.row.room?.room_number}</span> &middot; balance due <strong className="mono" style={{ color: "var(--amber)" }}>{inr.format(balanceOf(pay.row))}</strong>
            {!invoices[pay.row.id] && <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 4 }}>No invoice exists yet. One will be created with GST from settings.</div>}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="pay-amt">Amount</label>
              <input id="pay-amt" type="number" min={0} className="form-input" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="pay-mode">Payment mode</label>
              <select id="pay-mode" className="form-select" value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                {PAYMENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
          </div>
        </Modal>
      )}
    </PageShell>
  )
}
