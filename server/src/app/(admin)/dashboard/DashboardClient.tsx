"use client"

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { PageShell, Panel, StatCard, StatusPill, EmptyState, type PillTone } from "@/components/admin"
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts"

/* ───────────────────────── helpers ───────────────────────── */

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
const fmt = (n: number) => inr.format(Math.round(n || 0))
const fmtShort = (n: number) =>
  n >= 100000 ? "₹" + (n / 100000).toFixed(1) + "L" : n >= 1000 ? "₹" + Math.round(n / 1000) + "k" : "₹" + Math.round(n)

const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const localDay = (iso: string) => ymd(new Date(iso))
const pct = (cur: number, prev: number): number | null => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null)

const ACTIVE = ["pending", "confirmed", "checked_in"]

/** Room is occupied on day `d` (YYYY-MM-DD) by a booking stay. */
const overlaps = (b: any, d: string) => b.check_in_date <= d && b.check_out_date > d

const ROOM_STATUS: { key: string; label: string; color: string }[] = [
  { key: "available", label: "Available", color: "var(--green)" },
  { key: "occupied", label: "Occupied", color: "var(--accent)" },
  { key: "cleaning", label: "Cleaning", color: "var(--amber)" },
  { key: "maintenance", label: "Maintenance", color: "var(--red)" },
  { key: "blocked", label: "Blocked", color: "var(--text-muted)" },
]

interface Data {
  rooms: any[]
  payments: any[]
  expenses: any[]
  bookings: any[]
  vipIds: Set<string>
  pendingCount: number
  invoices: any[]
  outstanding: number
  attendance: any[]
  notifs: any[]
  unread: number
  hk: any[] | null
  maint: any[] | null
}

/* ───────────────────────── icons ───────────────────────── */

const Ico = ({ d, size = 17 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)
const P = {
  out: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9",
  money: "M12 2v20M17 6.5H9.5a3 3 0 000 6h5a3 3 0 010 6H6",
  bed: "M3 18V6M3 14h18v4M21 14v-2a3 3 0 00-3-3h-7v5M7 11h.01",
  chart: "M3 3v18h18M7 15l4-4 3 3 5-6",
  login: "M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3",
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  due: "M4 4h16v16H4zM8 9h8M8 13h5",
  refresh: "M21 12a9 9 0 11-3-6.7M21 4v5h-5",
  plus: "M12 5v14M5 12h14",
  users: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8",
  bell: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0",
  card: "M2 5h20v14H2zM2 10h20",
  wrench: "M14.7 6.3a4 4 0 005 5L21 13l-8 8-3-3 8-8M9 4l2 2-7 7-2-2z",
  broom: "M19 3l-7 9M9 12l-6 9h9l3-6-6-3z",
}

/* ───────────────────────── small components ───────────────────────── */

const CSS = `
.dash-grid{display:grid;gap:16px}
.dash-kpi{grid-template-columns:repeat(6,minmax(0,1fr))}
.dash-2{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}
.dash-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.dash-mv{grid-template-columns:repeat(2,minmax(0,1fr))}
@media (max-width:1280px){.dash-kpi{grid-template-columns:repeat(3,minmax(0,1fr))}.dash-3{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:900px){.dash-2,.dash-mv{grid-template-columns:minmax(0,1fr)}}
@media (max-width:640px){.dash-kpi{grid-template-columns:repeat(2,minmax(0,1fr))}.dash-3{grid-template-columns:minmax(0,1fr)}}
@media (max-width:420px){.dash-kpi{grid-template-columns:minmax(0,1fr)}}
.dash-row{display:flex;align-items:center;gap:12px;padding:8px 16px;min-height:48px;border-bottom:1px solid var(--border);text-decoration:none;color:inherit}
.dash-row:last-child{border-bottom:none}
a.dash-row:hover{background:var(--bg-hover)}
a.dash-row:focus-visible,.dash-seg button:focus-visible,.dash-qa:focus-visible{outline:2px solid var(--accent-light);outline-offset:-2px}
.dash-seg{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--border);background:var(--ov-1);border-radius:8px}
.dash-seg button{border:none;background:transparent;color:var(--text-secondary);font:500 12px "DM Sans",sans-serif;padding:6px 12px;min-height:32px;border-radius:6px;cursor:pointer}
.dash-seg button:hover{color:var(--text-primary)}
.dash-seg button[aria-pressed="true"]{background:var(--bg-elevated);color:var(--text-primary);box-shadow:var(--shadow-card)}
.dash-h{padding:8px 16px;font-size:11px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:var(--text-muted);background:var(--ov-1);border-bottom:1px solid var(--border)}
.dash-t{font-size:13px;font-weight:500;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dash-s{font-size:12px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dash-qa{justify-content:flex-start;min-height:44px}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.dash-spin{animation:none!important}}
`

function Skel({ h }: { h: number }) {
  return <div className="skeleton" style={{ height: h, borderRadius: "var(--radius-lg)" }} />
}

function DashSkeleton() {
  return (
    <div className="dash-grid" aria-busy="true" aria-label="Loading dashboard">
      <div className="dash-grid dash-kpi">{Array.from({ length: 6 }).map((_, i) => <Skel key={i} h={112} />)}</div>
      <div className="dash-grid dash-2"><Skel h={340} /><Skel h={340} /></div>
      <div className="dash-grid dash-3"><Skel h={260} /><Skel h={260} /><Skel h={260} /></div>
    </div>
  )
}

function Row({ children, href }: { children: ReactNode; href?: string }) {
  return href ? <Link href={href} className="dash-row">{children}</Link> : <div className="dash-row">{children}</div>
}

function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[]; label: string }) {
  return (
    <div className="dash-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div style={{ padding: "12px 16px", minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--text-muted)" }}>{label}</div>
      <div className="mono" style={{ fontSize: 22, fontWeight: 600, marginTop: 4, color: tone || "var(--text-primary)" }}>{value}</div>
    </div>
  )
}

function ChartTip({ active, payload, label, money = true, suffix = "" }: any) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: "var(--bg-modal)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", boxShadow: "var(--shadow-card)" }}>
      <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, marginBottom: 4 }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 12, marginTop: 2 }}>
          <span style={{ color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: p.stroke || p.color || p.fill }} />
            {p.name}
          </span>
          <span className="mono" style={{ fontWeight: 600, color: "var(--text-primary)" }}>{money ? fmt(p.value) : p.value + suffix}</span>
        </div>
      ))}
    </div>
  )
}

const axis = { fill: "var(--text-muted)", fontSize: 11 }

function GuestRow({ b, tone, tag, vip }: { b: any; tone: PillTone; tag: string; vip?: boolean }) {
  return (
    <Row href="/bookings">
      <div style={{ width: 84, flexShrink: 0 }}><StatusPill tone={tone}>{tag}</StatusPill></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}>
          <span className="dash-t">{b.guest?.full_name ?? "Guest"}</span>
          {vip && <StatusPill tone="purple">VIP</StatusPill>}
        </div>
        <div className="dash-s">{b.booking_number}</div>
      </div>
      <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)", flexShrink: 0 }}>Room {b.room?.room_number ?? "-"}</span>
    </Row>
  )
}

/* ───────────────────────── main ───────────────────────── */

export default function DashboardClient() {
  const { profile } = useAuth()
  const db = createClient() as any
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [isMobile, setIsMobile] = useState(false)
  const [metric, setMetric] = useState<"revenue" | "occupancy">("revenue")
  const [range, setRange] = useState<"7" | "30">("30")

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const load = useCallback(async (silent = false) => {
    if (!profile?.hotel_id) return
    silent ? setRefreshing(true) : setLoading(true)
    setError(null)
    const now = new Date()
    const today = ymd(now)
    const yesterday = ymd(addDays(now, -1))
    const from30 = addDays(startOfDay(now), -29)
    const horizon = ymd(addDays(now, 8))
    const hid = profile.hotel_id
    // Isolated: never throws, returns null on failure (tables may not exist yet).
    const safe = async (q: any) => { try { const r = await q; return r.error ? null : (r.data ?? []) } catch { return null } }
    try {
      const [rooms, payments, expenses, bookings, pend, invoices, attendance, notifs, hk, maint] = await Promise.all([
        db.from("rooms").select("id, room_number, status, is_active").eq("hotel_id", hid).eq("is_active", true).order("room_number"),
        db.from("payments").select("amount, created_at").eq("hotel_id", hid).gte("created_at", from30.toISOString()),
        db.from("expenses").select("amount, expense_date").eq("hotel_id", hid).gte("expense_date", ymd(from30)),
        db.from("bookings")
          .select("id, booking_number, status, check_in_date, check_out_date, room_rate, total_nights, guest_id, guest:guests(full_name), room:rooms(room_number)")
          .eq("hotel_id", hid).in("status", [...ACTIVE, "checked_out"])
          .lte("check_in_date", horizon).gte("check_out_date", yesterday),
        db.from("bookings").select("id", { count: "exact", head: true }).eq("hotel_id", hid).eq("status", "pending"),
        db.from("invoices").select("id, invoice_number, balance_amount, due_date, guest:guests(full_name)")
          .eq("hotel_id", hid).in("payment_status", ["pending", "partial"]).gt("balance_amount", 0)
          .order("balance_amount", { ascending: false }).limit(200),
        db.from("attendance").select("id, status, check_in, staff:staff(full_name, role)").eq("hotel_id", hid).eq("date", today).eq("status", "present"),
        db.from("notifications").select("id, title, message, type, link, created_at", { count: "exact" })
          .eq("hotel_id", hid).eq("is_read", false).or(`profile_id.eq.${profile.id},profile_id.is.null`)
          .order("created_at", { ascending: false }).limit(5),
        safe(db.from("housekeeping_tasks").select("id, status, priority, room:rooms(room_number)").eq("hotel_id", hid).in("status", ["pending", "in_progress"])),
        safe(db.from("maintenance_requests").select("id, title, priority, status, room:rooms(room_number)").eq("hotel_id", hid).in("status", ["open", "in_progress"]).order("created_at", { ascending: false }).limit(20)),
      ])
      const firstErr = [rooms, payments, expenses, bookings, invoices].find((r: any) => r?.error)
      if (firstErr) { console.error("Dashboard query failed", firstErr.error); setError(firstErr.error.message) }

      const bks: any[] = bookings.data ?? []
      // VIP flag lives in migration 006: isolated lookup.
      let vipIds = new Set<string>()
      const arrivalGuestIds = bks.filter((b) => b.check_in_date === today).map((b) => b.guest_id).filter(Boolean)
      if (arrivalGuestIds.length) {
        const v = await safe(db.from("guests").select("id").in("id", arrivalGuestIds).eq("is_vip", true))
        if (v) vipIds = new Set(v.map((g: any) => g.id))
      }
      const invs: any[] = invoices.data ?? []
      setData({
        rooms: rooms.data ?? [],
        payments: payments.data ?? [],
        expenses: expenses.data ?? [],
        bookings: bks,
        vipIds,
        pendingCount: pend.count ?? 0,
        invoices: invs,
        outstanding: invs.reduce((s, i) => s + Number(i.balance_amount || 0), 0),
        attendance: attendance.data ?? [],
        notifs: notifs.data ?? [],
        unread: notifs.count ?? (notifs.data?.length ?? 0),
        hk, maint,
      })
      setUpdatedAt(new Date())
    } catch (e: any) {
      console.error("Dashboard load failed", e)
      setError(e?.message ?? "Failed to load")
    } finally {
      setLoading(false); setRefreshing(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.hotel_id, profile?.id])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) load(true) }, 60000)
    return () => clearInterval(t)
  }, [load])

  const m = useMemo(() => {
    if (!data) return null
    const now = new Date()
    const today = ymd(now), yesterday = ymd(addDays(now, -1))
    const totalRooms = data.rooms.length
    const occupied = data.rooms.filter((r) => r.status === "occupied").length
    const occPct = totalRooms ? Math.round((occupied / totalRooms) * 100) : 0
    const stayStatuses = ["checked_in", "checked_out"]
    const occYest = data.bookings.filter((b) => stayStatuses.includes(b.status) && overlaps(b, yesterday)).length
    const occYestPct = totalRooms ? Math.round((occYest / totalRooms) * 100) : 0

    const sumDay = (rows: any[], day: string) => rows.filter((p) => localDay(p.created_at) === day).reduce((s, p) => s + Number(p.amount || 0), 0)
    const revToday = sumDay(data.payments, today)
    const revYest = sumDay(data.payments, yesterday)

    const sold = data.bookings.filter((b) => stayStatuses.includes(b.status) && overlaps(b, today))
    const roomRev = sold.reduce((s, b) => s + Number(b.room_rate || 0), 0)
    const adr = sold.length ? roomRev / sold.length : 0
    const revpar = totalRooms ? roomRev / totalRooms : 0

    const arrivals = data.bookings.filter((b) => b.check_in_date === today && ["pending", "confirmed"].includes(b.status))
    const departures = data.bookings.filter((b) => b.check_out_date === today && b.status === "checked_in")
    const inHouse = data.bookings.filter((b) => b.status === "checked_in").length
    const checkedInToday = data.bookings.filter((b) => b.check_in_date === today && b.status === "checked_in").length

    const forecast = Array.from({ length: 7 }).map((_, i) => {
      const d = addDays(now, i), key = ymd(d)
      const n = data.bookings.filter((b) => ACTIVE.includes(b.status) && overlaps(b, key)).length
      return {
        label: i === 0 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }),
        occupancy: totalRooms ? Math.min(100, Math.round((n / totalRooms) * 100)) : 0,
      }
    })

    const trend = Array.from({ length: 30 }).map((_, i) => {
      const d = addDays(now, i - 29), key = ymd(d)
      return {
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        revenue: sumDay(data.payments, key),
        expenses: data.expenses.filter((e) => e.expense_date === key).reduce((s, e) => s + Number(e.amount || 0), 0),
      }
    })
    const rev30 = trend.reduce((s, t) => s + t.revenue, 0)
    const exp30 = trend.reduce((s, t) => s + t.expenses, 0)

    const statusCounts = ROOM_STATUS.map((s) => ({ ...s, n: data.rooms.filter((r) => r.status === s.key).length }))
    return { totalRooms, occupied, occPct, occDelta: occYestPct > 0 ? occPct - occYestPct : null, revToday, revDelta: pct(revToday, revYest), adr, revpar, soldCount: sold.length, arrivals, departures, inHouse, checkedInToday, forecast, trend, rev30, exp30, statusCounts }
  }, [data])

  const dateLabel = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })

  const actions = (
    <>
      {updatedAt && !isMobile && (
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
          Updated {updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
        </span>
      )}
      <button className="btn btn-secondary btn-sm" onClick={() => load(true)} disabled={refreshing || loading} aria-label="Refresh dashboard" style={{ minHeight: 32 }}>
        <span className="dash-spin" style={{ display: "inline-flex", animation: refreshing ? "spin 0.8s linear infinite" : undefined }}><Ico d={P.refresh} size={14} /></span>
        {!isMobile && "Refresh"}
      </button>
      <Link href="/bookings" className="btn btn-primary btn-sm" style={{ minHeight: 32 }}><Ico d={P.plus} size={14} />{isMobile ? "Booking" : "New booking"}</Link>
    </>
  )

  const chartData: any[] = m ? (metric === "occupancy" ? m.forecast : range === "7" ? m.trend.slice(-7) : m.trend) : []
  const sliceRev = m ? chartData.reduce((s: number, t: any) => s + (t.revenue ?? 0), 0) : 0
  const sliceExp = m ? chartData.reduce((s: number, t: any) => s + (t.expenses ?? 0), 0) : 0
  const hasChartData = metric === "occupancy" ? (m?.forecast.some((f) => f.occupancy > 0) ?? false) : sliceRev > 0 || sliceExp > 0

  return (
    <PageShell title="Dashboard" subtitle={dateLabel} actions={actions}>
      <style>{CSS}</style>
      {error && (
        <div role="alert" style={{ marginBottom: 16, padding: "10px 14px", borderRadius: "var(--radius-sm)", background: "var(--red-bg)", border: "1px solid var(--red-border)", color: "var(--red)", fontSize: 13 }}>
          Some figures could not be loaded: {error}
        </div>
      )}
      {loading || !data || !m ? <DashSkeleton /> : (
        <div className="dash-grid">
          {/* KPI row */}
          <div className="dash-grid dash-kpi">
            <StatCard label="Occupancy" value={`${m.occPct}%`} icon={<Ico d={P.bed} />} accent="var(--accent)" delta={m.occDelta} sub={`${m.occupied} of ${m.totalRooms} rooms`} />
            <StatCard label="ADR" value={fmt(m.adr)} icon={<Ico d={P.chart} />} accent="var(--blue)" delta={null} sub={`${m.soldCount} room night${m.soldCount === 1 ? "" : "s"} sold`} />
            <StatCard label="RevPAR" value={fmt(m.revpar)} icon={<Ico d={P.chart} />} accent="var(--accent-light)" delta={null} sub="Room revenue per room" />
            <StatCard label="Revenue today" value={fmt(m.revToday)} icon={<Ico d={P.money} />} accent="var(--green)" delta={m.revDelta} />
            <StatCard label="Arrivals" value={m.arrivals.length + m.checkedInToday} icon={<Ico d={P.login} />} accent="var(--blue)" delta={null} sub={`${m.checkedInToday} checked in, ${m.arrivals.length} to come`} />
            <StatCard label="Departures" value={m.departures.length} icon={<Ico d={P.out} />} accent="var(--amber)" delta={null} sub={m.departures.length ? "Still in house, due out today" : "None due out today"} />
          </div>

          {/* Chart + room status */}
          <div className="dash-grid dash-2">
            <Panel
              title={metric === "revenue" ? "Revenue and expenses" : "Occupancy forecast"}
              subtitle={metric === "revenue" ? `Last ${range} days, net ${fmt(sliceRev - sliceExp)}` : "Next 7 days, from pending, confirmed and in-house bookings"}
              action={
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <Seg label="Chart metric" value={metric} onChange={setMetric} options={[{ v: "revenue", label: "Revenue" }, { v: "occupancy", label: "Occupancy" }]} />
                  {metric === "revenue" && <Seg label="Date range" value={range} onChange={setRange} options={[{ v: "7", label: "7 days" }, { v: "30", label: "30 days" }]} />}
                </div>
              }>
              {!hasChartData ? (
                <EmptyState
                  title={metric === "revenue" ? "No payments or expenses in this range" : "No upcoming stays on the books"}
                  description={metric === "revenue" ? "Recorded payments and expenses will plot here." : "The forecast fills in as bookings are created."}
                />
              ) : (
                <div style={{ height: 260, minWidth: 0 }}>
                  <ResponsiveContainer width="100%" height={260} minWidth={0}>
                    {metric === "revenue" ? (
                      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--green)" stopOpacity={0.28} /><stop offset="100%" stopColor="var(--green)" stopOpacity={0} /></linearGradient>
                          <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--red)" stopOpacity={0.2} /><stop offset="100%" stopColor="var(--red)" stopOpacity={0} /></linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                        <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval={range === "7" ? (isMobile ? 1 : 0) : isMobile ? 9 : 4} />
                        <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={fmtShort} width={48} />
                        <Tooltip content={<ChartTip />} cursor={{ stroke: "var(--border)" }} />
                        <Area type="monotone" isAnimationActive={false} dataKey="revenue" name="Revenue" stroke="var(--green)" strokeWidth={2} fill="url(#gRev)" />
                        <Area type="monotone" isAnimationActive={false} dataKey="expenses" name="Expenses" stroke="var(--red)" strokeWidth={2} fill="url(#gExp)" />
                      </AreaChart>
                    ) : (
                      <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                        <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval={0} />
                        <YAxis domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => v + "%"} width={40} />
                        <Tooltip content={<ChartTip money={false} suffix="%" />} cursor={{ fill: "var(--ov-2)" }} />
                        <Bar isAnimationActive={false} dataKey="occupancy" name="Occupancy" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
              {hasChartData && metric === "revenue" && (
                <div style={{ display: "flex", gap: 16, marginTop: 8, fontSize: 12, color: "var(--text-secondary)" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 3, borderRadius: 2, background: "var(--green)" }} />Revenue {fmt(sliceRev)}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 3, borderRadius: 2, background: "var(--red)" }} />Expenses {fmt(sliceExp)}</span>
                </div>
              )}
            </Panel>

            <Panel title="Room status" subtitle={`${m.totalRooms} active room${m.totalRooms === 1 ? "" : "s"}`}
              action={<Link href="/rooms" className="btn btn-ghost btn-sm">Manage</Link>}>
              {data.rooms.length === 0 ? (
                <EmptyState title="No rooms yet" description="Add rooms to see their live status here." action={<Link href="/rooms" className="btn btn-primary btn-sm">Add rooms</Link>} />
              ) : (
                <>
                  <div role="img" aria-label="Room status split" style={{ display: "flex", height: 8, borderRadius: 4, overflow: "hidden", background: "var(--ov-2)", gap: 2 }}>
                    {m.statusCounts.filter((s) => s.n > 0).map((s) => <div key={s.key} style={{ flex: s.n, background: s.color }} />)}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px", marginTop: 16 }}>
                    {m.statusCounts.map((s) => (
                      <div key={s.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-secondary)" }}>
                        <span style={{ width: 8, height: 8, borderRadius: 2, background: s.color, flexShrink: 0 }} />
                        <span style={{ flex: 1 }}>{s.label}</span>
                        <b className="mono" style={{ color: "var(--text-primary)" }}>{s.n}</b>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(48px,1fr))", gap: 8, marginTop: 16 }}>
                    {data.rooms.map((r) => {
                      const s = ROOM_STATUS.find((x) => x.key === r.status) ?? ROOM_STATUS[4]
                      return (
                        <div key={r.id} title={`Room ${r.room_number}: ${s.label}`} aria-label={`Room ${r.room_number}, ${s.label}`}
                          className="mono"
                          style={{ height: 32, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, fontSize: 12, fontWeight: 600, color: s.color, border: `1px solid ${s.color}`, background: "var(--ov-1)" }}>
                          {r.room_number}
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </Panel>
          </div>

          {/* Arrivals + departures */}
          <div className="dash-grid dash-mv">
            <Panel title="Today's arrivals" subtitle={`${m.arrivals.length} expected, ${m.checkedInToday} already in`} padded={false}
              action={<Link href="/bookings" className="btn btn-ghost btn-sm">Bookings</Link>}>
              {m.arrivals.length === 0 ? (
                <EmptyState title="No arrivals to come" description={m.checkedInToday ? "Everyone expected today has checked in." : "Nobody is booked to arrive today."} />
              ) : (
                <div style={{ maxHeight: 320, overflowY: "auto" }}>
                  {m.arrivals.map((b) => <GuestRow key={b.id} b={b} tone="blue" tag="Arriving" vip={data.vipIds.has(b.guest_id)} />)}
                </div>
              )}
            </Panel>
            <Panel title="Today's departures" subtitle={`${m.departures.length} due out, ${m.inHouse} in house`} padded={false}
              action={<Link href="/billing" className="btn btn-ghost btn-sm">Billing</Link>}>
              {m.departures.length === 0 ? (
                <EmptyState title="No departures due" description="No in-house guest is due to check out today." />
              ) : (
                <div style={{ maxHeight: 320, overflowY: "auto" }}>
                  {m.departures.map((b) => <GuestRow key={b.id} b={b} tone="amber" tag="Due out" />)}
                </div>
              )}
            </Panel>
          </div>

          {/* Operations */}
          <div className="dash-grid dash-3">
            <Panel title="Housekeeping" subtitle="Cleaning tasks" padded={false}
              action={<Link href="/housekeeping" className="btn btn-ghost btn-sm">Open</Link>}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", borderBottom: data.hk === null ? "none" : "1px solid var(--border)" }}>
                <Stat label="Dirty rooms" value={data.rooms.filter((r) => r.status === "cleaning").length} tone="var(--amber)" />
                <Stat label="Pending" value={data.hk ? data.hk.filter((t) => t.status === "pending").length : "-"} />
                <Stat label="Working" value={data.hk ? data.hk.filter((t) => t.status === "in_progress").length : "-"} tone="var(--blue)" />
              </div>
              {data.hk === null ? (
                <div style={{ padding: "0 16px 16px", fontSize: 13, color: "var(--text-muted)" }}>Task data is not available yet. Room counts above still reflect live status.</div>
              ) : data.hk.length === 0 ? (
                <div style={{ padding: "16px", fontSize: 13, color: "var(--text-muted)" }}>No open cleaning tasks.</div>
              ) : data.hk.slice(0, 4).map((t) => (
                <Row key={t.id} href="/housekeeping">
                  <div style={{ flex: 1, minWidth: 0 }}><div className="dash-t">Room {t.room?.room_number ?? "-"}</div></div>
                  <StatusPill tone={t.status === "in_progress" ? "blue" : "gray"}>{t.status === "in_progress" ? "In progress" : "Pending"}</StatusPill>
                </Row>
              ))}
            </Panel>

            <Panel title="Open maintenance" subtitle={data.maint ? `${data.maint.length} open request${data.maint.length === 1 ? "" : "s"}` : "Requests"} padded={false}
              action={<Link href="/maintenance" className="btn btn-ghost btn-sm">Open</Link>}>
              {data.maint === null ? (
                <EmptyState title="Maintenance data unavailable" description="Requests could not be read for this property." />
              ) : data.maint.length === 0 ? (
                <EmptyState title="Nothing open" description="No maintenance requests need attention." />
              ) : data.maint.slice(0, 5).map((t) => (
                <Row key={t.id} href="/maintenance">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dash-t">{t.title}</div>
                    <div className="dash-s">{t.room?.room_number ? "Room " + t.room.room_number : "General"}</div>
                  </div>
                  <StatusPill tone={(t.priority === "urgent" ? "red" : t.priority === "high" ? "amber" : "gray") as PillTone}>{t.priority}</StatusPill>
                </Row>
              ))}
            </Panel>

            <Panel title="Unpaid invoices" subtitle={`${fmt(data.outstanding)} across ${data.invoices.length}`} padded={false}
              action={<Link href="/billing" className="btn btn-ghost btn-sm">Billing</Link>}>
              {data.invoices.length === 0 ? (
                <EmptyState title="Nothing owed" description="Every invoice is paid." />
              ) : data.invoices.slice(0, 5).map((i) => (
                <Row key={i.id} href={`/billing/${i.id}`}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dash-t">{i.guest?.full_name ?? "Guest"}</div>
                    <div className="dash-s">{i.invoice_number}</div>
                  </div>
                  <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: "var(--red)" }}>{fmt(Number(i.balance_amount))}</span>
                </Row>
              ))}
            </Panel>
          </div>

          <div className="dash-grid dash-3">
            <Panel title="Staff on duty" subtitle="Marked present today" padded={false}
              action={<Link href="/attendance" className="btn btn-ghost btn-sm">Attendance</Link>}>
              {data.attendance.length === 0 ? (
                <EmptyState title="No one marked present" description="Today's attendance has not been recorded." />
              ) : data.attendance.slice(0, 5).map((a) => (
                <Row key={a.id}>
                  <div className="avatar avatar-sm" style={{ background: "var(--ov-2)", color: "var(--text-secondary)" }}>{(a.staff?.full_name || "?").charAt(0).toUpperCase()}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dash-t">{a.staff?.full_name ?? "Staff"}</div>
                    <div className="dash-s" style={{ textTransform: "capitalize" }}>{a.staff?.role ?? ""}</div>
                  </div>
                  {a.check_in && <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>{new Date(a.check_in).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>}
                </Row>
              ))}
            </Panel>

            <Panel title="Unread notifications" subtitle={`${data.unread} unread`} padded={false}
              action={<Link href="/notifications" className="btn btn-ghost btn-sm">View all</Link>}>
              {data.notifs.length === 0 ? (
                <EmptyState title="Nothing unread" description="New alerts will show up here." />
              ) : data.notifs.map((n) => (
                <Row key={n.id} href={n.link || "/notifications"}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: n.type === "error" ? "var(--red)" : n.type === "warning" ? "var(--amber)" : n.type === "success" ? "var(--green)" : "var(--blue)" }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="dash-t">{n.title}</div>
                    {n.message && <div className="dash-s">{n.message}</div>}
                  </div>
                </Row>
              ))}
            </Panel>

            <Panel title="Shortcuts" subtitle={data.pendingCount ? `${data.pendingCount} booking${data.pendingCount === 1 ? "" : "s"} waiting for confirmation` : "No bookings waiting for confirmation"}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
                {[
                  { href: "/bookings", label: "New booking", d: P.plus },
                  { href: "/guests", label: "Guests", d: P.users },
                  { href: "/rooms", label: "Rooms", d: P.bed },
                  { href: "/billing", label: "Billing", d: P.card },
                  { href: "/expenses", label: "Expenses", d: P.money },
                  { href: "/analytics", label: "Analytics", d: P.chart },
                ].map((a) => (
                  <Link key={a.href} href={a.href} className="btn btn-secondary dash-qa">
                    <Ico d={a.d} size={15} />{a.label}
                  </Link>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </PageShell>
  )
}
