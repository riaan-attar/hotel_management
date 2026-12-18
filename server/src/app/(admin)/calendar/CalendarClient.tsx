"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { PageShell, Modal, StatusPill, EmptyState } from "@/components/admin"
import { BookingFormModal, type RoomOption } from "@/components/front-desk/BookingFormModal"
import {
  addDays, checkInBooking, checkOutBooking, fmtDateLong, friendlyBookingError, inr, nightsBetween, parseYmd, todayStr, ymd,
} from "@/components/front-desk/ops"

interface CalBooking {
  id: string
  booking_number: string
  guest_id: string
  room_id: string
  check_in_date: string
  check_out_date: string
  status: "pending" | "confirmed" | "checked_in" | "checked_out"
  room_rate: number
  total_nights: number
  num_adults: number
  num_children: number
  source: string | null
  guest: { full_name: string; phone: string | null } | null
}

const STATUS_STYLE: Record<string, { bg: string; border: string; fg: string; tone: "amber" | "blue" | "green" | "gray"; label: string }> = {
  pending: { bg: "rgba(253,203,110,0.22)", border: "rgba(253,203,110,0.6)", fg: "#fdcb6e", tone: "amber", label: "Pending" },
  confirmed: { bg: "rgba(116,185,255,0.22)", border: "rgba(116,185,255,0.6)", fg: "#74b9ff", tone: "blue", label: "Confirmed" },
  checked_in: { bg: "rgba(0,184,148,0.24)", border: "rgba(0,184,148,0.65)", fg: "#2fd9b4", tone: "green", label: "Checked in" },
  checked_out: { bg: "rgba(255,255,255,0.08)", border: "rgba(255,255,255,0.2)", fg: "#a0a0b8", tone: "gray", label: "Checked out" },
}
const ROOM_DOT: Record<string, string> = {
  available: "var(--green)", occupied: "var(--blue)", cleaning: "var(--amber)", maintenance: "var(--red)", blocked: "var(--text-muted)",
}
const HATCH = "repeating-linear-gradient(135deg, rgba(255,255,255,0.07) 0 6px, transparent 6px 12px)"

const chev = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

export default function CalendarClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const db = createClient() as any

  const [start, setStart] = useState(todayStr())
  const [span, setSpan] = useState<14 | 30>(14)
  const [rooms, setRooms] = useState<RoomOption[]>([])
  const [bookings, setBookings] = useState<CalBooking[]>([])
  const [loading, setLoading] = useState(true)
  const [mobile, setMobile] = useState(false)
  const [newOpen, setNewOpen] = useState<{ roomId?: string; date?: string } | null>(null)
  const [selected, setSelected] = useState<CalBooking | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [newOut, setNewOut] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const on = () => setMobile(window.innerWidth < 768)
    on()
    window.addEventListener("resize", on)
    return () => window.removeEventListener("resize", on)
  }, [])

  const colW = mobile ? 46 : 56
  const labelW = mobile ? 104 : 168
  const days = useMemo(() => Array.from({ length: span }, (_, i) => addDays(start, i)), [start, span])
  const end = addDays(start, span)
  const today = todayStr()

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    const [rRes, bRes] = await Promise.all([
      db.from("rooms").select("id, room_number, floor, status, price_override, room_type:room_types(name, base_price)").eq("is_active", true).order("floor").order("room_number"),
      db
        .from("bookings")
        .select("id, booking_number, guest_id, room_id, check_in_date, check_out_date, status, room_rate, total_nights, num_adults, num_children, source, guest:guests(full_name, phone)")
        .in("status", ["pending", "confirmed", "checked_in", "checked_out"])
        .lt("check_in_date", end)
        .gt("check_out_date", start),
    ])
    if (rRes.error) toast.error("Failed to load rooms: " + rRes.error.message)
    if (bRes.error) toast.error("Failed to load bookings: " + bRes.error.message)
    setRooms((rRes.data || []) as RoomOption[])
    setBookings((bRes.data || []) as CalBooking[])
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.hotel_id, start, end])

  useEffect(() => { load() }, [load])

  const naturalSort = (a: RoomOption, b: RoomOption) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true })
  const floors = useMemo(() => {
    const m = new Map<number | string, RoomOption[]>()
    rooms.slice().sort(naturalSort).forEach((r) => {
      const k = r.floor ?? "-"
      m.set(k, [...(m.get(k) || []), r])
    })
    return Array.from(m.entries()).sort((a, b) => Number(a[0]) - Number(b[0]))
  }, [rooms])

  const byRoom = useMemo(() => {
    const m = new Map<string, CalBooking[]>()
    bookings.forEach((b) => m.set(b.room_id, [...(m.get(b.room_id) || []), b]))
    return m
  }, [bookings])

  const occupancy = useMemo(() => {
    const total = rooms.length || 1
    return days.map((d) => {
      const n = bookings.filter((b) => b.check_in_date <= d && d < b.check_out_date).length
      return Math.min(100, Math.round((n / total) * 100))
    })
  }, [days, bookings, rooms])

  function openBooking(b: CalBooking) {
    setSelected(b)
    setNewOut(b.check_out_date)
    setBalance(null)
    ;(async () => {
      const { data } = await db.from("invoices").select("balance_amount").eq("booking_id", b.id).limit(1)
      setBalance(data && data[0] ? Number(data[0].balance_amount) : Number(b.room_rate) * Number(b.total_nights))
    })()
  }

  function clickCell(r: RoomOption, d: string) {
    if (!can(ACTIONS.CREATE_BOOKING)) return toast.error("You do not have permission to create bookings")
    if (r.status === "maintenance" || r.status === "blocked") return toast.error(`Room ${r.room_number} is ${r.status}`)
    if (d < today) return toast.error("Cannot create a booking in the past")
    setNewOpen({ roomId: r.id, date: d })
  }

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true)
    try {
      await fn()
      toast.success(ok)
      setSelected(null)
      await load()
    } catch (e: any) {
      toast.error(friendlyBookingError(e))
    } finally {
      setBusy(false)
    }
  }

  async function changeCheckout(b: CalBooking, to: string) {
    if (to <= b.check_in_date) return toast.error("Check-out must be after check-in")
    const clash = bookings.some((o) => o.id !== b.id && o.room_id === b.room_id && o.status !== "checked_out" && o.check_in_date < to && o.check_out_date > b.check_in_date)
    if (clash) return toast.error("Room is not available for these dates")
    await run(async () => {
      const { error } = await db.from("bookings").update({ check_out_date: to, total_nights: nightsBetween(b.check_in_date, to) }).eq("id", b.id)
      if (error) throw error
    }, "Stay updated")
  }

  const roomOf = (id: string) => rooms.find((r) => r.id === id)
  const availableRooms = rooms.filter((r) => r.status !== "maintenance" && r.status !== "blocked")
  const gridW = span * colW
  const rangeLabel = `${parseYmd(start).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} - ${parseYmd(addDays(start, span - 1)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`

  const toolbar = (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <div className="filter-tabs" role="group" aria-label="Range">
        {[14, 30].map((n) => (
          <button key={n} className={"filter-tab" + (span === n ? " active" : "")} onClick={() => setSpan(n as 14 | 30)}>{n} days</button>
        ))}
      </div>
      {can(ACTIONS.CREATE_BOOKING) && (
        <button className="btn btn-primary btn-sm" style={{ minHeight: mobile ? 44 : undefined }} onClick={() => setNewOpen({ date: today })}>New booking</button>
      )}
    </div>
  )

  return (
    <PageShell title="Reservation calendar" subtitle={rangeLabel} actions={toolbar}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
        <button className="btn btn-secondary btn-icon" style={mobile ? { width: 44, height: 44 } : undefined} aria-label="Previous period" onClick={() => setStart(addDays(start, -7))}>{chev("M15 18l-6-6 6-6")}</button>
        <button className="btn btn-secondary btn-sm" style={{ minHeight: mobile ? 44 : undefined }} onClick={() => setStart(today)}>Today</button>
        <button className="btn btn-secondary btn-icon" style={mobile ? { width: 44, height: 44 } : undefined} aria-label="Next period" onClick={() => setStart(addDays(start, 7))}>{chev("M9 18l6-6-6-6")}</button>
        <input type="date" className="form-input" style={{ width: 160, minHeight: mobile ? 44 : undefined }} aria-label="Jump to date" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} />
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginLeft: "auto", fontSize: 11.5, color: "var(--text-secondary)" }}>
          {Object.entries(STATUS_STYLE).map(([k, s]) => (
            <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: s.bg, border: `1px solid ${s.border}` }} />{s.label}
            </span>
          ))}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: HATCH, border: "1px solid var(--border)" }} />Out of service
          </span>
        </div>
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 360 }} />
      ) : rooms.length === 0 ? (
        <div className="panel"><EmptyState title="No active rooms" description="Add rooms first to see the reservation calendar." action={<Link className="btn btn-primary btn-sm" href="/rooms">Go to rooms</Link>} /></div>
      ) : (
        <div className="panel" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ overflow: "auto", maxHeight: "calc(100vh - 230px)", minHeight: 280, WebkitOverflowScrolling: "touch" }}>
            <div style={{ width: labelW + gridW, minWidth: "100%" }}>
              {/* Header */}
              <div style={{ display: "flex", position: "sticky", top: 0, zIndex: 6, background: "var(--bg-surface)", borderBottom: "1px solid var(--border)" }}>
                <div style={{ position: "sticky", left: 0, zIndex: 7, width: labelW, flexShrink: 0, background: "var(--bg-surface)", borderRight: "1px solid var(--border)", padding: "10px 12px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.6 }}>Room</div>
                {days.map((d) => {
                  const dt = parseYmd(d)
                  const wk = dt.getDay() === 0 || dt.getDay() === 6
                  const isToday = d === today
                  return (
                    <div key={d} style={{ width: colW, flexShrink: 0, textAlign: "center", padding: "6px 0", borderRight: "1px solid rgba(255,255,255,0.04)", background: isToday ? "rgba(108,92,231,0.22)" : wk ? "rgba(255,255,255,0.03)" : "transparent", color: isToday ? "var(--accent-light)" : "var(--text-secondary)" }}>
                      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4, color: isToday ? "var(--accent-light)" : "var(--text-muted)" }}>{dt.toLocaleDateString("en-IN", { weekday: "short" })}</div>
                      <div className="mono" style={{ fontSize: 14, fontWeight: 600 }}>{dt.getDate()}</div>
                      {(dt.getDate() === 1 || d === start) && <div style={{ fontSize: 9, color: "var(--text-muted)" }}>{dt.toLocaleDateString("en-IN", { month: "short" })}</div>}
                    </div>
                  )
                })}
              </div>

              {floors.map(([floor, list]) => (
                <div key={String(floor)}>
                  <div style={{ display: "flex", background: "rgba(255,255,255,0.03)", borderBottom: "1px solid var(--border)" }}>
                    <div style={{ position: "sticky", left: 0, padding: "5px 12px", fontSize: 11, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                      {floor === "-" ? "Unassigned floor" : `Floor ${floor}`}
                    </div>
                  </div>
                  {list.map((r) => {
                    const oos = r.status === "maintenance" || r.status === "blocked"
                    const rowBookings = byRoom.get(r.id) || []
                    return (
                      <div key={r.id} style={{ display: "flex", height: 44, borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                        <div style={{ position: "sticky", left: 0, zIndex: 3, width: labelW, flexShrink: 0, background: "var(--bg-surface)", borderRight: "1px solid var(--border)", padding: "0 12px", display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          <span title={r.status} aria-label={`Status ${r.status}`} style={{ width: 8, height: 8, borderRadius: "50%", background: ROOM_DOT[r.status] || "var(--text-muted)", flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div className="mono" style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.1 }}>{r.room_number}</div>
                            <div style={{ fontSize: 10.5, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.room_type?.name || "Room"}</div>
                          </div>
                        </div>
                        <div style={{ position: "relative", width: gridW, flexShrink: 0, background: oos ? HATCH : undefined }}>
                          <div style={{ display: "flex", height: "100%" }}>
                            {days.map((d) => {
                              const dt = parseYmd(d)
                              const wk = dt.getDay() === 0 || dt.getDay() === 6
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() => clickCell(r, d)}
                                  aria-label={`Room ${r.room_number}, ${d}`}
                                  className="cal-cell"
                                  style={{ width: colW, height: "100%", flexShrink: 0, border: "none", borderRight: "1px solid rgba(255,255,255,0.04)", padding: 0, cursor: oos ? "not-allowed" : "pointer", background: d === today ? "rgba(108,92,231,0.12)" : wk ? "rgba(255,255,255,0.025)" : "transparent" }}
                                />
                              )
                            })}
                          </div>
                          {rowBookings.map((b) => {
                            const s = STATUS_STYLE[b.status]
                            const from = Math.max(0, nightsBetween(start, b.check_in_date))
                            const to = Math.min(span, nightsBetween(start, b.check_out_date))
                            const clipL = b.check_in_date < start
                            const clipR = b.check_out_date > end
                            const left = (clipL ? 0 : from + 0.5) * colW
                            const right = (clipR ? span : to + 0.5) * colW
                            const width = Math.min(gridW, right) - left - 2
                            if (width <= 0) return null
                            const name = b.guest?.full_name || "Guest"
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() => openBooking(b)}
                                title={`${name} | ${b.booking_number} | ${b.check_in_date} to ${b.check_out_date} | ${s.label}`}
                                aria-label={`${name}, ${b.booking_number}, ${s.label}`}
                                style={{ position: "absolute", top: 6, height: 32, left: left + 1, width, zIndex: 2, background: s.bg, border: `1px solid ${s.border}`, color: s.fg, borderRadius: 8, borderTopLeftRadius: clipL ? 0 : 8, borderBottomLeftRadius: clipL ? 0 : 8, borderTopRightRadius: clipR ? 0 : 8, borderBottomRightRadius: clipR ? 0 : 8, padding: "0 8px", fontSize: 11.5, fontWeight: 600, fontFamily: "inherit", textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: "pointer" }}
                              >
                                {name}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}

              {/* Occupancy footer */}
              <div style={{ display: "flex", position: "sticky", bottom: 0, zIndex: 6, background: "var(--bg-surface)", borderTop: "1px solid var(--border)" }}>
                <div style={{ position: "sticky", left: 0, zIndex: 7, width: labelW, flexShrink: 0, background: "var(--bg-surface)", borderRight: "1px solid var(--border)", padding: "10px 12px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.6 }}>Occupancy</div>
                {occupancy.map((p, i) => (
                  <div key={days[i]} className="mono" style={{ width: colW, flexShrink: 0, textAlign: "center", padding: "10px 0", fontSize: 11.5, fontWeight: 600, color: p >= 80 ? "var(--green)" : p >= 40 ? "var(--text-primary)" : "var(--text-muted)", background: days[i] === today ? "rgba(108,92,231,0.12)" : "transparent" }}>
                    {p}%
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`.cal-cell:hover:not(:disabled){background:rgba(108,92,231,0.16)!important}.cal-cell:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}`}</style>

      <BookingFormModal
        open={!!newOpen}
        onClose={() => setNewOpen(null)}
        rooms={availableRooms}
        defaultRoomId={newOpen?.roomId}
        defaultCheckIn={newOpen?.date}
        onCreated={load}
      />

      {selected && (() => {
        const b = selected
        const r = roomOf(b.room_id)
        const s = STATUS_STYLE[b.status]
        const nights = nightsBetween(b.check_in_date, b.check_out_date)
        const row = (k: string, v: React.ReactNode) => (
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 13 }}>
            <span style={{ color: "var(--text-muted)" }}>{k}</span><span style={{ textAlign: "right" }}>{v}</span>
          </div>
        )
        return (
          <Modal
            open
            onClose={() => setSelected(null)}
            title={b.guest?.full_name || "Booking"}
            footer={
              <>
                {(b.status === "pending" || b.status === "confirmed") && can(ACTIONS.CANCEL_BOOKING) && (
                  <button className="btn btn-danger" disabled={busy} onClick={() => { if (window.confirm("Cancel this booking?")) run(async () => { const { error } = await db.from("bookings").update({ status: "cancelled" }).eq("id", b.id); if (error) throw error }, "Booking cancelled") }}>Cancel booking</button>
                )}
                {(b.status === "pending" || b.status === "confirmed") && (
                  <button className="btn btn-primary" disabled={busy} onClick={() => run(() => checkInBooking(db, b), "Guest checked in")}>Check in</button>
                )}
                {b.status === "checked_in" && (
                  <button className="btn btn-primary" disabled={busy} onClick={() => run(() => checkOutBooking(db, b.id), "Guest checked out")}>Check out</button>
                )}
              </>
            }
          >
            <div style={{ marginBottom: 10 }}><StatusPill tone={s.tone}>{s.label}</StatusPill></div>
            {row("Booking", <span className="mono">{b.booking_number}</span>)}
            {row("Phone", b.guest?.phone || "-")}
            {row("Room", r ? `${r.room_number} (${r.room_type?.name || "Room"})` : "-")}
            {row("Check-in", fmtDateLong(b.check_in_date))}
            {row("Check-out", fmtDateLong(b.check_out_date))}
            {row("Guests", `${b.num_adults} adult${b.num_adults === 1 ? "" : "s"}${b.num_children ? `, ${b.num_children} child${b.num_children === 1 ? "" : "ren"}` : ""}`)}
            {row("Nights", nights)}
            {row("Rate", `${inr.format(Number(b.room_rate))} x ${nights} = ${inr.format(Number(b.room_rate) * nights)}`)}
            {row("Balance due", balance === null ? "..." : <span style={{ color: balance > 0 ? "var(--amber)" : "var(--green)", fontWeight: 600 }}>{inr.format(balance)}</span>)}
            {b.status !== "checked_out" && (
              <div style={{ marginTop: 16 }}>
                <label className="form-label" htmlFor="cal-out">Change check-out date</label>
                <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                  <input id="cal-out" type="date" className="form-input" style={{ flex: 1, minWidth: 140 }} min={addDays(b.check_in_date, 1)} value={newOut} onChange={(e) => setNewOut(e.target.value)} />
                  <button className="btn btn-secondary" disabled={busy || newOut === b.check_out_date || !newOut} onClick={() => changeCheckout(b, newOut)}>Apply</button>
                  <button className="btn btn-secondary" disabled={busy} onClick={() => changeCheckout(b, addDays(b.check_out_date, 1))}>Extend 1 night</button>
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 6 }}>Invoice totals are not recalculated automatically.</div>
              </div>
            )}
            {balance !== null && balance > 0 && (
              <div style={{ marginTop: 12 }}>
                <Link href="/front-desk" className="btn btn-ghost btn-sm">Collect payment at front desk</Link>
              </div>
            )}
          </Modal>
        )
      })()}
    </PageShell>
  )
}
