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

type Status = "pending" | "confirmed" | "checked_in" | "checked_out" | "cancelled" | "no_show"
const STATUS_META: Record<Status, { label: string; tone: PillTone }> = {
  pending: { label: "Pending", tone: "amber" },
  confirmed: { label: "Confirmed", tone: "blue" },
  checked_in: { label: "Checked in", tone: "green" },
  checked_out: { label: "Checked out", tone: "gray" },
  cancelled: { label: "Cancelled", tone: "red" },
  no_show: { label: "No show", tone: "red" },
}
const TABS: { key: string; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "checked_in", label: "In house" },
  { key: "checked_out", label: "Checked out" },
  { key: "cancelled", label: "Cancelled" },
]
const SOURCES = ["direct", "phone", "walk_in", "website", "booking_com", "makemytrip", "airbnb", "other"]
const srcLabel = (s: string | null) => (s ? s.replace(/_/g, " ") : "direct")

function localISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number)
  return localISO(new Date(y, m - 1, d + n))
}
function nightsBetween(a: string, b: string) {
  if (!a || !b) return 0
  const [y1, m1, d1] = a.split("-").map(Number)
  const [y2, m2, d2] = b.split("-").map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}
const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })

function friendlyError(err: any, fallback: string) {
  const msg: string = err?.message || ""
  if (err?.code === "23P01" || msg.includes("bookings_no_overlap")) return "Room not available for these dates. Pick another room or different dates."
  if (err?.code === "23505") return "A duplicate record exists. Please retry."
  return msg ? `${fallback}: ${msg}` : fallback
}

const Icon = {
  search: <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>,
  plus: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 5v14M5 12h14" /></svg>,
  cal: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  door: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M14 12h.01" /></svg>,
  out: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>,
  rupee: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 4h12M6 9h12M9 4c6 0 6 9 0 9H6l8 7" /></svg>,
}

interface NewForm {
  guest_id: string
  room_id: string
  check_in_date: string
  check_out_date: string
  num_adults: number
  num_children: number
  source: string
  room_rate: string
  special_requests: string
}

export default function BookingsClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState("all")
  const [q, setQ] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [mobile, setMobile] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<{ b: any; kind: "cancel" | "no_show" } | null>(null)

  // create modal
  const [open, setOpen] = useState(false)
  const [settings, setSettings] = useState<any>(null)
  const [guests, setGuests] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [busyRooms, setBusyRooms] = useState<Set<string>>(new Set())
  const [guestQ, setGuestQ] = useState("")
  const [quickAdd, setQuickAdd] = useState(false)
  const [qa, setQa] = useState({ full_name: "", phone: "", email: "" })
  const [saving, setSaving] = useState(false)
  const today = localISO()
  const [form, setForm] = useState<NewForm>({
    guest_id: "", room_id: "", check_in_date: today, check_out_date: addDays(today, 1),
    num_adults: 1, num_children: 0, source: "direct", room_rate: "", special_requests: "",
  })

  useEffect(() => {
    const on = () => setMobile(window.innerWidth < 768)
    on()
    window.addEventListener("resize", on)
    return () => window.removeEventListener("resize", on)
  }, [])

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    const { data, error } = await db
      .from("bookings")
      .select("*, guest:guests(id, full_name, phone), room:rooms(id, room_number, floor)")
      .eq("hotel_id", profile.hotel_id)
      .order("check_in_date", { ascending: false })
      .limit(500)
    if (error) {
      setLoadError(error.message)
      toast.error("Could not load bookings: " + error.message)
    } else {
      setLoadError(null)
      setRows(data || [])
    }
    setLoading(false)
  }, [profile?.hotel_id])

  useEffect(() => { load() }, [load])

  // ---------- derived ----------
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows.length }
    rows.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1 })
    return c
  }, [rows])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return rows.filter((r) => {
      if (tab !== "all" && r.status !== tab) return false
      if (from && r.check_out_date < from) return false
      if (to && r.check_in_date > to) return false
      if (!s) return true
      return (
        (r.booking_number || "").toLowerCase().includes(s) ||
        (r.guest?.full_name || "").toLowerCase().includes(s) ||
        (r.guest?.phone || "").toLowerCase().includes(s) ||
        (r.room?.room_number || "").toLowerCase().includes(s)
      )
    })
  }, [rows, tab, q, from, to])

  const stats = useMemo(() => {
    const arrivals = rows.filter((r) => r.check_in_date === today && (r.status === "pending" || r.status === "confirmed")).length
    const departures = rows.filter((r) => r.check_out_date === today && r.status === "checked_in").length
    const inHouse = rows.filter((r) => r.status === "checked_in").length
    const upcoming = rows
      .filter((r) => r.status === "pending" || r.status === "confirmed")
      .reduce((s, r) => s + Number(r.room_rate) * Number(r.total_nights), 0)
    return { arrivals, departures, inHouse, upcoming }
  }, [rows, today])

  // ---------- status transitions ----------
  async function transition(b: any, next: Status) {
    setBusyId(b.id)
    const patch: any = { status: next }
    if (next === "checked_in") patch.actual_check_in = new Date().toISOString()
    if (next === "checked_out") patch.actual_check_out = new Date().toISOString()
    const { error } = await db.from("bookings").update(patch).eq("id", b.id).eq("hotel_id", profile!.hotel_id)
    if (error) {
      toast.error(friendlyError(error, "Could not update booking"))
      setBusyId(null)
      return
    }
    if (next === "checked_in") {
      const { error: re } = await db.from("rooms").update({ status: "occupied" }).eq("id", b.room_id).eq("hotel_id", profile!.hotel_id)
      if (re) toast.error("Guest was checked in, but the room status did not change: " + re.message + ". Update the room on the Rooms page.")
    }
    if (next === "checked_out") {
      // room -> cleaning + housekeeping task are handled by a DB trigger (006)
      const { data: g } = await db.from("guests").select("total_stays").eq("id", b.guest_id).maybeSingle()
      if (g) await db.from("guests").update({ total_stays: (g.total_stays || 0) + 1 }).eq("id", b.guest_id)
    }
    toast.success(`Booking ${b.booking_number}: ${STATUS_META[next].label.toLowerCase()}`)
    setBusyId(null)
    setConfirmAction(null)
    load()
  }

  function actionsFor(b: any) {
    const out: { label: string; run: () => void; cls: string }[] = []
    if (b.status === "pending")
      out.push({ label: "Confirm", cls: "btn-primary", run: () => transition(b, "confirmed") })
    if (b.status === "pending" || b.status === "confirmed")
      out.push({ label: "Check in", cls: b.status === "confirmed" ? "btn-primary" : "btn-secondary", run: () => transition(b, "checked_in") })
    if (b.status === "checked_in")
      out.push({ label: "Check out", cls: "btn-primary", run: () => transition(b, "checked_out") })
    if ((b.status === "pending" || b.status === "confirmed") && can(ACTIONS.CANCEL_BOOKING)) {
      out.push({ label: "No show", cls: "btn-ghost", run: () => setConfirmAction({ b, kind: "no_show" }) })
      out.push({ label: "Cancel", cls: "btn-danger", run: () => setConfirmAction({ b, kind: "cancel" }) })
    }
    return out
  }

  // ---------- create modal data ----------
  async function openCreate() {
    setOpen(true)
    setQuickAdd(false)
    setGuestQ("")
    setQa({ full_name: "", phone: "", email: "" })
    setForm({ guest_id: "", room_id: "", check_in_date: today, check_out_date: addDays(today, 1), num_adults: 1, num_children: 0, source: "direct", room_rate: "", special_requests: "" })
    const hid = profile!.hotel_id
    const [s, g, r] = await Promise.all([
      db.from("settings").select("*").eq("hotel_id", hid).maybeSingle(),
      db.from("guests").select("id, full_name, phone").eq("hotel_id", hid).order("full_name").limit(1000),
      db.from("rooms").select("id, room_number, floor, status, price_override, room_type:room_types(name, base_price)").eq("hotel_id", hid).eq("is_active", true).order("room_number"),
    ])
    if (s.error) toast.error("Could not load settings: " + s.error.message)
    if (g.error) toast.error("Could not load guests: " + g.error.message)
    if (r.error) toast.error("Could not load rooms: " + r.error.message)
    setSettings(s.data)
    setGuests(g.data || [])
    setRooms(r.data || [])
  }

  // overlapping bookings for chosen dates
  useEffect(() => {
    if (!open || !profile?.hotel_id) return
    if (nightsBetween(form.check_in_date, form.check_out_date) < 1) { setBusyRooms(new Set()); return }
    let cancelled = false
    ;(async () => {
      const { data, error } = await db
        .from("bookings")
        .select("room_id")
        .eq("hotel_id", profile.hotel_id)
        .in("status", ["pending", "confirmed", "checked_in"])
        .lt("check_in_date", form.check_out_date)
        .gt("check_out_date", form.check_in_date)
      if (cancelled) return
      if (error) { toast.error("Could not check room availability: " + error.message); return }
      const set = new Set<string>((data || []).map((x: any) => x.room_id))
      setBusyRooms(set)
      setForm((f) => (f.room_id && set.has(f.room_id) ? { ...f, room_id: "" } : f))
    })()
    return () => { cancelled = true }
  }, [open, form.check_in_date, form.check_out_date, profile?.hotel_id])

  const availableRooms = useMemo(
    () => rooms.filter((r) => !busyRooms.has(r.id) && r.status !== "maintenance" && r.status !== "blocked"),
    [rooms, busyRooms]
  )
  const nights = nightsBetween(form.check_in_date, form.check_out_date)
  const rate = Number(form.room_rate) || 0
  const visibleGuests = useMemo(() => {
    const s = guestQ.trim().toLowerCase()
    return guests.filter((g) => !s || g.full_name.toLowerCase().includes(s) || (g.phone || "").includes(s)).slice(0, 50)
  }, [guests, guestQ])

  function pickRoom(id: string) {
    const r = rooms.find((x) => x.id === id)
    const def = r ? Number(r.price_override ?? r.room_type?.base_price ?? 0) : 0
    setForm((f) => ({ ...f, room_id: id, room_rate: def ? String(def) : f.room_rate }))
  }

  async function submitCreate() {
    if (!profile?.hotel_id) return
    if (nights < 1) return toast.error("Check-out must be after check-in")
    if (!form.room_id) return toast.error("Select a room")
    if (!(rate > 0)) return toast.error("Enter a nightly room rate")
    if (form.num_adults < 1) return toast.error("Enter at least one adult")
    setSaving(true)
    try {
      let guestId = form.guest_id
      if (quickAdd) {
        if (!qa.full_name.trim()) { toast.error("Guest name is required"); return }
        const { data, error } = await db
          .from("guests")
          .insert({ hotel_id: profile.hotel_id, full_name: qa.full_name.trim(), phone: qa.phone.trim() || null, email: qa.email.trim() || null })
          .select("id")
          .single()
        if (error) { toast.error("Could not add guest: " + error.message); return }
        guestId = data.id
      }
      if (!guestId) { toast.error("Select or add a guest"); return }

      const prefix = settings?.booking_prefix || "BK"
      let lastErr: any = null
      for (let attempt = 0; attempt < 3; attempt++) {
        const suffix = Date.now().toString(36).slice(-4).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase()
        const booking_number = `${prefix}-${today.replace(/-/g, "").slice(2)}-${suffix}`
        const { error } = await db.from("bookings").insert({
          hotel_id: profile.hotel_id,
          booking_number,
          guest_id: guestId,
          room_id: form.room_id,
          check_in_date: form.check_in_date,
          check_out_date: form.check_out_date,
          num_adults: form.num_adults,
          num_children: form.num_children,
          status: "confirmed",
          source: form.source,
          room_rate: rate,
          total_nights: nights,
          special_requests: form.special_requests.trim() || null,
          created_by: profile.id,
        })
        if (!error) { lastErr = null; toast.success(`Booking ${booking_number} created`); break }
        lastErr = error
        if (error.code !== "23505" || !String(error.message).includes("booking_number")) break
      }
      if (lastErr) { toast.error(friendlyError(lastErr, "Could not create booking")); return }
      setOpen(false)
      load()
    } finally {
      setSaving(false)
    }
  }

  const canCreate = can(ACTIONS.CREATE_BOOKING)

  // ---------- render ----------
  return (
    <PageShell
      title="Bookings"
      subtitle={`${rows.length} reservations with guest, room, dates and status`}
      actions={canCreate ? <button className="btn btn-primary" onClick={openCreate}>{Icon.plus} New booking</button> : null}
    >
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "repeat(2,1fr)" : "repeat(4,1fr)", gap: 12, marginBottom: 16 }}>
        <StatCard label="Arrivals today" value={stats.arrivals} icon={Icon.cal} accent="var(--blue)" />
        <StatCard label="Departures today" value={stats.departures} icon={Icon.out} accent="var(--amber)" />
        <StatCard label="In house" value={stats.inHouse} icon={Icon.door} accent="var(--green)" />
        <StatCard label="Upcoming value" value={inr.format(stats.upcoming)} icon={Icon.rupee} accent="var(--purple)" sub="Pending + confirmed" />
      </div>

      <FilterBar>
        <div className="filter-tabs" style={{ maxWidth: "100%" }}>
          {TABS.map((t) => (
            <button key={t.key} className={"filter-tab" + (tab === t.key ? " active" : "")} onClick={() => setTab(t.key)}>
              {t.label}<span className="tab-count">{counts[t.key] || 0}</span>
            </button>
          ))}
        </div>
        <div className="search-wrap">
          {Icon.search}
          <input className="search-input" placeholder="Search booking number, guest or room" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bookings" />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input type="date" className="form-input" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <span style={{ color: "var(--text-muted)", fontSize: 12 }}>to</span>
          <input type="date" className="form-input" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          {(from || to) && <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(""); setTo("") }}>Clear</button>}
        </div>
      </FilterBar>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 52 }} />)}
        </div>
      ) : loadError ? (
        <EmptyState title="Could not load bookings" description={loadError} action={<button className="btn btn-secondary" onClick={load}>Retry</button>} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={rows.length === 0 ? "No bookings yet" : "No bookings match your filters"}
          description={rows.length === 0 ? "Create a booking with the New booking button." : "Try a different status, date range or search term."}
          icon={Icon.cal}
          action={rows.length === 0 && canCreate ? <button className="btn btn-primary" onClick={openCreate}>New booking</button> : undefined}
        />
      ) : mobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filtered.map((b) => {
            const m = STATUS_META[b.status as Status] || { label: b.status, tone: "gray" as PillTone }
            return (
              <div key={b.id} className="panel" style={{ padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <span className="mono" style={{ fontSize: 12, color: "var(--accent-light)" }}>{b.booking_number}</span>
                  <StatusPill tone={m.tone}>{m.label}</StatusPill>
                </div>
                <div style={{ fontWeight: 600, marginTop: 8 }}>{b.guest?.full_name || "Unknown guest"}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  Room {b.room?.room_number || "-"} · {fmtDate(b.check_in_date)} to {fmtDate(b.check_out_date)} · {b.total_nights}n
                </div>
                <div className="mono" style={{ marginTop: 6, fontWeight: 600 }}>{inr.format(Number(b.room_rate) * Number(b.total_nights))}</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  {actionsFor(b).map((a) => (
                    <button key={a.label} className={`btn btn-sm ${a.cls}`} style={{ minHeight: 44 }} disabled={busyId === b.id} onClick={a.run}>{a.label}</button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="panel">
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Booking</th><th>Guest</th><th>Room</th><th>Stay</th><th>Guests</th><th>Source</th><th style={{ textAlign: "right" }}>Amount</th><th>Status</th><th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const m = STATUS_META[b.status as Status] || { label: b.status, tone: "gray" as PillTone }
                  return (
                    <tr key={b.id}>
                      <td className="mono" style={{ color: "var(--accent-light)", fontSize: 12 }}>{b.booking_number}</td>
                      <td>
                        {b.guest ? <Link href={`/guests/${b.guest.id}`} style={{ color: "var(--text-primary)", fontWeight: 500 }}>{b.guest.full_name}</Link> : "Unknown"}
                        {b.guest?.phone && <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{b.guest.phone}</div>}
                      </td>
                      <td className="mono">{b.room?.room_number || "-"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {fmtDate(b.check_in_date)} <span style={{ color: "var(--text-muted)" }}>to</span> {fmtDate(b.check_out_date)}
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{b.total_nights} night{b.total_nights === 1 ? "" : "s"}</div>
                      </td>
                      <td>{b.num_adults}A{b.num_children ? ` ${b.num_children}C` : ""}</td>
                      <td style={{ textTransform: "capitalize", color: "var(--text-secondary)" }}>{srcLabel(b.source)}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{inr.format(Number(b.room_rate) * Number(b.total_nights))}</td>
                      <td><StatusPill tone={m.tone}>{m.label}</StatusPill></td>
                      <td>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          {actionsFor(b).map((a) => (
                            <button key={a.label} className={`btn btn-sm ${a.cls}`} disabled={busyId === b.id} onClick={a.run}>{a.label}</button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirm cancel / no-show */}
      <Modal
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.kind === "cancel" ? "Cancel booking?" : "Mark as no-show?"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setConfirmAction(null)}>Keep booking</button>
            <button className="btn btn-danger" disabled={busyId === confirmAction?.b.id} onClick={() => confirmAction && transition(confirmAction.b, confirmAction.kind === "cancel" ? "cancelled" : "no_show")}>
              {confirmAction?.kind === "cancel" ? "Cancel booking" : "Mark no-show"}
            </button>
          </>
        }
      >
        <p style={{ color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.6 }}>
          {confirmAction?.b.booking_number} for {confirmAction?.b.guest?.full_name}, room {confirmAction?.b.room?.room_number}. The room will be released for these dates.
        </p>
      </Modal>

      {/* Create booking */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New booking"
        size="lg"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" disabled={saving} onClick={submitCreate}>{saving ? "Saving..." : "Create booking"}</button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 14 }}>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="form-label" htmlFor="bk-guest">Guest</label>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuickAdd((v) => !v)}>{quickAdd ? "Pick existing guest" : "Quick add new guest"}</button>
            </div>
            {quickAdd ? (
              <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1.4fr 1fr 1.4fr", gap: 8 }}>
                <input className="form-input" placeholder="Full name *" value={qa.full_name} onChange={(e) => setQa({ ...qa, full_name: e.target.value })} aria-label="Guest full name" />
                <input className="form-input" placeholder="Phone" value={qa.phone} onChange={(e) => setQa({ ...qa, phone: e.target.value })} aria-label="Guest phone" />
                <input className="form-input" type="email" placeholder="Email" value={qa.email} onChange={(e) => setQa({ ...qa, email: e.target.value })} aria-label="Guest email" />
              </div>
            ) : (
              <>
                <input className="form-input" placeholder="Search guests by name or phone" value={guestQ} onChange={(e) => setGuestQ(e.target.value)} aria-label="Search guests" />
                <select id="bk-guest" className="form-select" value={form.guest_id} onChange={(e) => setForm({ ...form, guest_id: e.target.value })}>
                  <option value="">Select guest ({visibleGuests.length} shown)</option>
                  {visibleGuests.map((g) => <option key={g.id} value={g.id}>{g.full_name}{g.phone ? ` - ${g.phone}` : ""}</option>)}
                </select>
              </>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="bk-in">Check-in</label>
            <input id="bk-in" type="date" className="form-input" min={today} value={form.check_in_date}
              onChange={(e) => {
                const v = e.target.value
                setForm((f) => ({ ...f, check_in_date: v, check_out_date: f.check_out_date <= v ? addDays(v, 1) : f.check_out_date }))
              }} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bk-out">Check-out</label>
            <input id="bk-out" type="date" className="form-input" min={addDays(form.check_in_date, 1)} value={form.check_out_date} onChange={(e) => setForm({ ...form, check_out_date: e.target.value })} />
          </div>

          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="bk-room">Room ({availableRooms.length} available for {Math.max(nights, 0)} night{nights === 1 ? "" : "s"})</label>
            <select id="bk-room" className="form-select" value={form.room_id} onChange={(e) => pickRoom(e.target.value)}>
              <option value="">Select room</option>
              {availableRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.room_number} - {r.room_type?.name || "Room"} - {inr.format(Number(r.price_override ?? r.room_type?.base_price ?? 0))}/night
                </option>
              ))}
            </select>
            {nights >= 1 && availableRooms.length === 0 && <span style={{ fontSize: 12, color: "var(--amber)" }}>No rooms free for these dates.</span>}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="bk-ad">Adults</label>
            <input id="bk-ad" type="number" min={1} className="form-input" value={form.num_adults} onChange={(e) => setForm({ ...form, num_adults: Math.max(1, Number(e.target.value) || 1) })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bk-ch">Children</label>
            <input id="bk-ch" type="number" min={0} className="form-input" value={form.num_children} onChange={(e) => setForm({ ...form, num_children: Math.max(0, Number(e.target.value) || 0) })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bk-src">Source</label>
            <select id="bk-src" className="form-select" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
              {SOURCES.map((s) => <option key={s} value={s}>{srcLabel(s)}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bk-rate">Rate per night (INR)</label>
            <input id="bk-rate" type="number" min={0} className="form-input" value={form.room_rate} onChange={(e) => setForm({ ...form, room_rate: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="bk-req">Special requests</label>
            <textarea id="bk-req" className="form-textarea" value={form.special_requests} onChange={(e) => setForm({ ...form, special_requests: e.target.value })} />
          </div>
          <div className="panel" style={{ gridColumn: "1 / -1", padding: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ color: "var(--text-muted)", fontSize: 12 }}>{nights > 0 ? nights : 0} night{nights === 1 ? "" : "s"} x {inr.format(rate)}</span>
            <span className="mono" style={{ fontSize: 18, fontWeight: 600 }}>{inr.format(Math.max(nights, 0) * rate)}</span>
          </div>
        </div>
      </Modal>
    </PageShell>
  )
}
