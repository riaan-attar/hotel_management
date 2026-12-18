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

function Skel({ h, w = "100%", r }: { h: number; w?: number | string; r?: number }) {
  return <div className="skeleton" style={{ height: h, width: w, borderRadius: r }} />
}

function DashSkeleton() {
  return (
    <div style={{ display: "grid", gap: 14 }} aria-busy="true" aria-label="Loading dashboard">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 14 }}>
        {Array.from({ length: 6 }).map((_, i) => <Skel key={i} h={104} r={12} />)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 14 }}>
        <Skel h={260} r={12} /><Skel h={260} r={12} /><Skel h={260} r={12} />
      </div>
    </div>
  )
}

function Row({ children, href }: { children: ReactNode; href?: string }) {
  const style = {
    display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", minHeight: 44,
    borderBottom: "1px solid var(--border)", textDecoration: "none", color: "inherit",
  } as const
  return href ? <Link href={href} className="dash-row" style={style}>{children}</Link> : <div style={style}>{children}</div>
}

function Mini({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div style={{ flex: 1, minWidth: 90, padding: "12px 14px", background: "var(--bg-elevated)", borderRadius: "var(--radius-sm)", border: "1px solid var(--border)" }}>
      <div style={{ fontSize: 10.5, fontWeight: 600, letterSpacing: 0.5, textTransform: "uppercase", color: "var(--text-muted)" }}>{label}</div>
      <div className="mono" style={{ fontSize: 22, fontWeight: 600, marginTop: 4, color: tone || "var(--text-primary)" }}>{value}</div>
    </div>
  )
}

function ChartTip({ active, payload, label, money = true, suffix = "" }: any) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hover)", borderRadius: 10, padding: "10px 14px", boxShadow: "var(--shadow-card)" }}>
      <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, marginBottom: 6 }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 12, marginBottom: 2 }}>
          <span style={{ color: "var(--text-secondary)" }}>
            <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: p.color || p.fill, marginRight: 6 }} />
            {p.name}
          </span>
          <span className="mono" style={{ fontWeight: 600 }}>{money ? fmt(p.value) : p.value + suffix}</span>
        </div>
      ))}
    </div>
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

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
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

  /* ── derived ── */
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

  const first = (profile?.full_name || "").split(" ")[0]
  const hr = new Date().getHours()
  const greeting = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening"
  const dateLabel = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })

  const actions = (
    <>
      {updatedAt && !isMobile && (
        <span style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
          Updated {updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
        </span>
      )}
      <button className="btn btn-secondary btn-sm" onClick={() => load(true)} disabled={refreshing || loading} aria-label="Refresh dashboard">
        <span style={{ display: "inline-flex", animation: refreshing ? "spin 0.8s linear infinite" : undefined }}><Ico d={P.refresh} size={14} /></span>
        {!isMobile && "Refresh"}
      </button>
      <Link href="/bookings" className="btn btn-primary btn-sm"><Ico d={P.plus} size={14} />{isMobile ? "Booking" : "New booking"}</Link>
    </>
  )

  const cols = (min: number) => `repeat(auto-fit,minmax(min(${min}px,100%),1fr))`

  return (
    <PageShell title={`${greeting}${first ? ", " + first : ""}`} subtitle={dateLabel} actions={actions}>
      <style>{`.dash-row:hover{background:var(--bg-hover)} .dash-row:focus-visible{outline:2px solid var(--accent);outline-offset:-2px} @keyframes spin{to{transform:rotate(360deg)}}`}</style>
      {error && (
        <div role="alert" style={{ marginBottom: 14, padding: "10px 14px", borderRadius: "var(--radius-sm)", background: "var(--red-bg)", border: "1px solid var(--red-border)", color: "var(--red)", fontSize: 13 }}>
          Some data could not be loaded: {error}
        </div>
      )}
      {loading || !data || !m ? <DashSkeleton /> : (
        <div style={{ display: "grid", gap: 14 }}>
          {/* KPI row */}
          <div style={{ display: "grid", gridTemplateColumns: cols(190), gap: 14 }}>
            <StatCard label="Today's revenue" value={fmt(m.revToday)} icon={<Ico d={P.money} />} accent="var(--green)" delta={m.revDelta} />
            <StatCard label="Occupancy" value={`${m.occPct}%`} icon={<Ico d={P.bed} />} accent="var(--accent)" delta={m.occDelta} sub={`${m.occupied} of ${m.totalRooms} rooms`} />
            <StatCard label="ADR" value={fmt(m.adr)} icon={<Ico d={P.chart} />} accent="var(--blue)" delta={null} sub={`${m.soldCount} room night${m.soldCount === 1 ? "" : "s"} sold`} />
            <StatCard label="RevPAR" value={fmt(m.revpar)} icon={<Ico d={P.chart} />} accent="var(--purple)" delta={null} sub="Room revenue per available room" />
            <StatCard label="Check-ins today" value={m.checkedInToday} icon={<Ico d={P.login} />} accent="var(--blue)" delta={null} sub={`${m.arrivals.length} still expected`} />
            <StatCard label="Pending bookings" value={data.pendingCount} icon={<Ico d={P.clock} />} accent="var(--amber)" delta={null} sub="Awaiting confirmation" />
            <StatCard label="Outstanding dues" value={fmt(data.outstanding)} icon={<Ico d={P.due} />} accent="var(--red)" delta={null} sub={`${data.invoices.length} open invoice${data.invoices.length === 1 ? "" : "s"}`} />
          </div>

          {/* Row 2: movement (wide) + forecast */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0,1.5fr) minmax(0,1fr)", gap: 14 }}>
            <Panel title="Today's movement" subtitle="Arrivals and departures" padded={false}
              action={<Link href="/bookings" className="btn btn-ghost btn-sm">All bookings</Link>}>
              <div style={{ display: "flex", gap: 10, padding: "14px 18px", flexWrap: "wrap" }}>
                <Mini label="Arrivals" value={m.arrivals.length} tone="var(--blue)" />
                <Mini label="Departures" value={m.departures.length} tone="var(--amber)" />
                <Mini label="In-house" value={m.inHouse} tone="var(--green)" />
              </div>
              {m.arrivals.length === 0 && m.departures.length === 0 ? (
                <EmptyState title="No movement scheduled" description="No arrivals or departures are expected today." />
              ) : (
                <div style={{ borderTop: "1px solid var(--border)", maxHeight: 300, overflowY: "auto" }}>
                  {m.arrivals.map((b) => (
                    <Row key={"a" + b.id} href="/bookings">
                      <StatusPill tone="blue">Arrival</StatusPill>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, display: "flex", gap: 6, alignItems: "center" }}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.guest?.full_name ?? "Guest"}</span>
                          {data.vipIds.has(b.guest_id) && <StatusPill tone="purple">VIP</StatusPill>}
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{b.booking_number}</div>
                      </div>
                      <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>Room {b.room?.room_number ?? "-"}</span>
                    </Row>
                  ))}
                  {m.departures.map((b) => (
                    <Row key={"d" + b.id} href="/bookings">
                      <StatusPill tone="amber">Departure</StatusPill>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.guest?.full_name ?? "Guest"}</div>
                        <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{b.booking_number}</div>
                      </div>
                      <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>Room {b.room?.room_number ?? "-"}</span>
                    </Row>
                  ))}
                </div>
              )}
            </Panel>

            <Panel title="7-day occupancy forecast" subtitle="Based on pending, confirmed and in-house bookings">
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={m.forecast} margin={{ top: 5, right: 4, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "rgba(240,240,248,0.45)", fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
                    <YAxis domain={[0, 100]} tick={{ fill: "rgba(240,240,248,0.45)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => v + "%"} />
                    <Tooltip content={<ChartTip money={false} suffix="%" />} cursor={{ fill: "rgba(255,255,255,0.04)" }} />
                    <Bar dataKey="occupancy" name="Occupancy" fill="#a29bfe" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          {/* Row 3: revenue vs expenses (wide) + room map */}
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0,1.5fr) minmax(0,1fr)", gap: 14 }}>
            <Panel title="Revenue vs expenses" subtitle="Last 30 days"
              action={
                <div style={{ textAlign: "right" }}>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 600, color: m.rev30 - m.exp30 >= 0 ? "var(--green)" : "var(--red)" }}>{fmt(m.rev30 - m.exp30)}</div>
                  <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>net</div>
                </div>
              }>
              <div style={{ height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={m.trend} margin={{ top: 5, right: 4, left: isMobile ? -16 : 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#00b894" stopOpacity={0.3} /><stop offset="100%" stopColor="#00b894" stopOpacity={0} /></linearGradient>
                      <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e17055" stopOpacity={0.25} /><stop offset="100%" stopColor="#e17055" stopOpacity={0} /></linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "rgba(240,240,248,0.45)", fontSize: 10 }} axisLine={false} tickLine={false} interval={isMobile ? 9 : 4} />
                    <YAxis tick={{ fill: "rgba(240,240,248,0.45)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={fmtShort} width={44} />
                    <Tooltip content={<ChartTip />} />
                    <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#00b894" strokeWidth={2} fill="url(#gRev)" />
                    <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#e17055" strokeWidth={2} fill="url(#gExp)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Room status" subtitle={`${m.totalRooms} active rooms`}
              action={<Link href="/rooms" className="btn btn-ghost btn-sm">Manage</Link>}>
              {data.rooms.length === 0 ? (
                <EmptyState title="No rooms yet" description="Add rooms to see their live status here." action={<Link href="/rooms" className="btn btn-primary btn-sm">Add rooms</Link>} />
              ) : (
                <>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(46px,1fr))", gap: 6 }}>
                    {data.rooms.map((r) => {
                      const s = ROOM_STATUS.find((x) => x.key === r.status) ?? ROOM_STATUS[4]
                      return (
                        <div key={r.id} title={`Room ${r.room_number}: ${s.label}`}
                          style={{ height: 40, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, fontSize: 12, fontWeight: 600, fontFamily: '"DM Mono",monospace', color: s.color, border: `1px solid ${s.color}`, background: "rgba(255,255,255,0.03)" }}>
                          {r.room_number}
                        </div>
                      )
                    })}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 14 }}>
                    {m.statusCounts.map((s) => (
                      <span key={s.key} style={{ fontSize: 11.5, color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 9, height: 9, borderRadius: 3, border: `2px solid ${s.color}` }} />
                        {s.label} <b className="mono" style={{ color: "var(--text-primary)" }}>{s.n}</b>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </Panel>
          </div>

          {/* Row 4: housekeeping / maintenance / dues / staff */}
          <div style={{ display: "grid", gridTemplateColumns: cols(300), gap: 14 }}>
            {(data.hk !== null || data.maint !== null) && (
              <Panel title="Operations" subtitle="Housekeeping and maintenance" padded={false}>
                <div style={{ display: "flex", gap: 10, padding: "14px 18px", flexWrap: "wrap" }}>
                  <Mini label="Awaiting clean" value={data.rooms.filter((r) => r.status === "cleaning").length} tone="var(--amber)" />
                  {data.hk !== null && <>
                    <Mini label="HK pending" value={data.hk.filter((t) => t.status === "pending").length} />
                    <Mini label="In progress" value={data.hk.filter((t) => t.status === "in_progress").length} tone="var(--blue)" />
                  </>}
                </div>
                {data.maint !== null && (
                  <div style={{ borderTop: "1px solid var(--border)" }}>
                    <div style={{ padding: "10px 18px 4px", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.5 }}>
                      Open maintenance ({data.maint.length})
                    </div>
                    {data.maint.length === 0 ? (
                      <div style={{ padding: "8px 18px 16px", fontSize: 13, color: "var(--text-muted)" }}>No open requests.</div>
                    ) : data.maint.slice(0, 4).map((t) => (
                      <Row key={t.id} href="/maintenance">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</div>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{t.room?.room_number ? "Room " + t.room.room_number : "General"}</div>
                        </div>
                        <StatusPill tone={(t.priority === "urgent" ? "red" : t.priority === "high" ? "amber" : "gray") as PillTone}>{t.priority}</StatusPill>
                      </Row>
                    ))}
                  </div>
                )}
              </Panel>
            )}

            <Panel title="Outstanding invoices" subtitle="Largest balances first" padded={false}
              action={<Link href="/billing" className="btn btn-ghost btn-sm">Billing</Link>}>
              {data.invoices.length === 0 ? (
                <EmptyState title="All settled" description="There are no unpaid invoices." />
              ) : data.invoices.slice(0, 6).map((i) => (
                <Row key={i.id} href={`/billing/${i.id}`}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.guest?.full_name ?? "Guest"}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{i.invoice_number}</div>
                  </div>
                  <span className="mono" style={{ fontSize: 13, fontWeight: 600, color: "var(--red)" }}>{fmt(Number(i.balance_amount))}</span>
                </Row>
              ))}
            </Panel>

            <Panel title="Staff on duty" subtitle="Marked present today" padded={false}
              action={<Link href="/attendance" className="btn btn-ghost btn-sm">Attendance</Link>}>
              {data.attendance.length === 0 ? (
                <EmptyState title="Nobody marked present" description="Attendance for today has not been recorded." />
              ) : data.attendance.slice(0, 7).map((a) => (
                <Row key={a.id}>
                  <div className="avatar avatar-sm">{(a.staff?.full_name || "?").charAt(0).toUpperCase()}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.staff?.full_name ?? "Staff"}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)", textTransform: "capitalize" }}>{a.staff?.role ?? ""}</div>
                  </div>
                  {a.check_in && <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{new Date(a.check_in).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>}
                </Row>
              ))}
            </Panel>

            <Panel title="Unread notifications" subtitle={`${data.unread} unread`} padded={false}
              action={<Link href="/notifications" className="btn btn-ghost btn-sm">View all</Link>}>
              {data.notifs.length === 0 ? (
                <EmptyState title="You're all caught up" description="No unread notifications." />
              ) : data.notifs.map((n) => (
                <Row key={n.id} href={n.link || "/notifications"}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: n.type === "error" ? "var(--red)" : n.type === "warning" ? "var(--amber)" : n.type === "success" ? "var(--green)" : "var(--blue)" }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n.title}</div>
                    {n.message && <div style={{ fontSize: 11.5, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n.message}</div>}
                  </div>
                </Row>
              ))}
            </Panel>
          </div>

          {/* Quick actions */}
          <Panel title="Quick actions">
            <div style={{ display: "grid", gridTemplateColumns: cols(150), gap: 10 }}>
              {[
                { href: "/bookings", label: "New booking", d: P.plus },
                { href: "/guests", label: "Guests", d: P.users },
                { href: "/rooms", label: "Rooms", d: P.bed },
                { href: "/billing", label: "Billing", d: P.card },
                { href: "/expenses", label: "Expenses", d: P.money },
                { href: "/analytics", label: "Analytics", d: P.chart },
              ].map((a) => (
                <Link key={a.href} href={a.href} className="btn btn-secondary" style={{ justifyContent: "flex-start", minHeight: 44 }}>
                  <Ico d={a.d} size={15} />{a.label}
                </Link>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </PageShell>
  )
}
