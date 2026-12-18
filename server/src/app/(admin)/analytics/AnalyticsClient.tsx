"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { toast } from "sonner"
import { PageShell, Panel, StatCard, EmptyState } from "@/components/admin"
import { AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
const fmt = (n: number) => inr.format(Math.round(n || 0))
const fmtShort = (n: number) =>
  Math.abs(n) >= 100000 ? "₹" + (n / 100000).toFixed(1) + "L" : Math.abs(n) >= 1000 ? "₹" + Math.round(n / 1000) + "k" : "₹" + Math.round(n)
const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const ACTIVE = ["pending", "confirmed", "checked_in", "checked_out"]
const RANGES = [7, 30, 90] as const

interface DayData { label: string; date: string; revenue: number; expenses: number; profit: number; occupancy: number }

const Tip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-hover)", borderRadius: 10, padding: "10px 14px", boxShadow: "var(--shadow-card)", minWidth: 150 }}>
      <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, marginBottom: 6 }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 12, marginBottom: 2 }}>
          <span style={{ color: "var(--text-secondary)" }}>
            <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: p.color, marginRight: 6 }} />{p.name}
          </span>
          <span className="mono" style={{ fontWeight: 600 }}>{p.dataKey === "occupancy" ? p.value + "%" : fmt(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

const Ico = ({ d }: { d: string }) => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

export default function AnalyticsClient() {
  const { profile } = useAuth()
  const db = createClient() as any
  const [range, setRange] = useState<(typeof RANGES)[number]>(30)
  const [data, setData] = useState<DayData[]>([])
  const [totalRooms, setTotalRooms] = useState(0)
  const [loading, setLoading] = useState(true)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const fetchAll = useCallback(async () => {
    if (!profile?.hotel_id) return
    setLoading(true)
    try {
      const hid = profile.hotel_id
      const today = new Date()
      const days: DayData[] = []
      for (let i = range - 1; i >= 0; i--) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
        days.push({ label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), date: ymd(d), revenue: 0, expenses: 0, profit: 0, occupancy: 0 })
      }
      const start = days[0].date, end = days[days.length - 1].date
      const startTs = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (range - 1)).toISOString()

      const [pay, exp, rooms, bk] = await Promise.all([
        db.from("payments").select("amount, created_at").eq("hotel_id", hid).gte("created_at", startTs),
        db.from("expenses").select("amount, expense_date").eq("hotel_id", hid).gte("expense_date", start).lte("expense_date", end),
        db.from("rooms").select("id").eq("hotel_id", hid).eq("is_active", true),
        db.from("bookings").select("check_in_date, check_out_date, status").eq("hotel_id", hid).in("status", ACTIVE).lte("check_in_date", end).gte("check_out_date", start),
      ])
      const err = [pay, exp, rooms, bk].find((r: any) => r.error)
      if (err) { console.error("Analytics query failed", err.error); toast.error("Could not load analytics: " + err.error.message + ". Refresh to try again.") }

      const roomCount = (rooms.data ?? []).length
      setTotalRooms(roomCount)
      const revBy: Record<string, number> = {}
      for (const p of pay.data ?? []) { const k = ymd(new Date(p.created_at)); revBy[k] = (revBy[k] || 0) + Number(p.amount || 0) }
      const expBy: Record<string, number> = {}
      for (const e of exp.data ?? []) expBy[e.expense_date] = (expBy[e.expense_date] || 0) + Number(e.amount || 0)

      setData(days.map((d) => {
        const occ = roomCount ? (bk.data ?? []).filter((b: any) => b.check_in_date <= d.date && b.check_out_date > d.date).length : 0
        const revenue = revBy[d.date] || 0, expenses = expBy[d.date] || 0
        return { ...d, revenue, expenses, profit: revenue - expenses, occupancy: roomCount ? Math.min(100, Math.round((occ / roomCount) * 100)) : 0 }
      }))
    } catch (e: any) {
      console.error(e); toast.error("Could not load analytics. Check your connection and refresh.")
    } finally { setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.hotel_id, range])

  useEffect(() => { fetchAll() }, [fetchAll])

  const s = useMemo(() => {
    const revenue = data.reduce((a, d) => a + d.revenue, 0)
    const expenses = data.reduce((a, d) => a + d.expenses, 0)
    const net = revenue - expenses
    const avgOcc = data.length ? Math.round(data.reduce((a, d) => a + d.occupancy, 0) / data.length) : 0
    const margin = revenue > 0 ? Math.round((net / revenue) * 100) : 0
    const hasRev = data.filter((d) => d.revenue > 0)
    const best = hasRev.length ? hasRev.reduce((a, b) => (b.revenue > a.revenue ? b : a)) : null
    const worst = data.length ? data.reduce((a, b) => (b.revenue < a.revenue ? b : a)) : null
    return { revenue, expenses, net, avgOcc, margin, best, worst }
  }, [data])

  const axis = { fill: "var(--text-secondary)", fontSize: isMobile ? 9 : 11 }
  const interval = range === 7 ? 0 : range === 30 ? (isMobile ? 6 : 3) : (isMobile ? 14 : 9)
  const cols = isMobile ? "repeat(2,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))"

  const actions = (
    <>
      <div className="filter-tabs" role="tablist" aria-label="Date range">
        {RANGES.map((r) => (
          <button key={r} role="tab" aria-selected={range === r} className={"filter-tab" + (range === r ? " active" : "")} onClick={() => setRange(r)}>{r}d</button>
        ))}
      </div>
      <button className="btn btn-secondary btn-sm" onClick={fetchAll} disabled={loading} aria-label="Refresh analytics">Refresh</button>
    </>
  )

  return (
    <PageShell title="Analytics" subtitle={`Revenue, expenses, profit and occupancy for the last ${range} days`} actions={actions}>
      {loading ? (
        <div style={{ display: "grid", gap: 14 }} aria-busy="true">
          <div style={{ display: "grid", gridTemplateColumns: cols, gap: 14 }}>
            {[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 104, borderRadius: 12 }} />)}
          </div>
          <div className="skeleton" style={{ height: 320, borderRadius: 12 }} />
          <div className="skeleton" style={{ height: 260, borderRadius: 12 }} />
        </div>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: cols, gap: 14 }}>
            <StatCard label="Total revenue" value={fmt(s.revenue)} icon={<Ico d="M3 17l6-6 4 4 8-8M15 7h6v6" />} accent="var(--green)" sub={`${range}-day payments received`} />
            <StatCard label="Total expenses" value={fmt(s.expenses)} icon={<Ico d="M3 7l6 6 4-4 8 8M15 17h6v-6" />} accent="var(--red)" sub={`${range}-day total`} />
            <StatCard label="Net profit" value={fmt(s.net)} icon={<Ico d="M12 2v20M17 6.5H9.5a3 3 0 000 6h5a3 3 0 010 6H6" />} accent={s.net >= 0 ? "var(--green)" : "var(--red)"} sub={`${s.margin}% margin`} />
            <StatCard label="Avg occupancy" value={`${s.avgOcc}%`} icon={<Ico d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 00-3-3h-7v5" />} accent="var(--purple)" sub={`${totalRooms} active rooms`} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 14 }}>
            <Panel title="Best revenue day" subtitle="Highest payments received">
              {s.best ? (
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
                  <div className="mono" style={{ fontSize: 24, fontWeight: 600, color: "var(--green)" }}>{fmt(s.best.revenue)}</div>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{s.best.label}</div>
                </div>
              ) : <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No payments recorded in this period.</div>}
            </Panel>
            <Panel title="Weakest revenue day" subtitle="Lowest payments received">
              {s.worst ? (
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
                  <div className="mono" style={{ fontSize: 24, fontWeight: 600, color: "var(--amber)" }}>{fmt(s.worst.revenue)}</div>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{s.worst.label}</div>
                </div>
              ) : <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No data.</div>}
            </Panel>
          </div>

          {s.revenue === 0 && s.expenses === 0 && s.avgOcc === 0 ? (
            <Panel><EmptyState title="No activity in this period" description="Record a payment, expense or booking to see trends here." /></Panel>
          ) : (
            <>
              <Panel title="Revenue, expenses and profit" subtitle={`Daily, last ${range} days`}>
                <div style={{ display: "flex", gap: 16, marginBottom: 10, fontSize: 12, color: "var(--text-secondary)", flexWrap: "wrap" }}>
                  {[["Revenue", "#00b894"], ["Expenses", "#e17055"], ["Profit", "#6c5ce7"]].map(([n, c]) => (
                    <span key={n} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 3, background: c, borderRadius: 2 }} />{n}</span>
                  ))}
                </div>
                <div style={{ height: isMobile ? 240 : 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data} margin={{ top: 5, right: 5, left: isMobile ? -16 : 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ov-2)" vertical={false} />
                      <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval={interval} />
                      <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={fmtShort} width={isMobile ? 38 : 50} />
                      <Tooltip content={<Tip />} />
                      <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#00b894" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                      <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#e17055" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                      <Line type="monotone" dataKey="profit" name="Profit" stroke="#6c5ce7" strokeWidth={2} dot={false} strokeDasharray="4 2" activeDot={{ r: 4, strokeWidth: 0 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Panel>

              <Panel title="Occupancy" subtitle="Share of active rooms booked each night">
                <div style={{ height: isMobile ? 200 : 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data} margin={{ top: 5, right: 5, left: isMobile ? -16 : 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="occGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a29bfe" stopOpacity={0.35} /><stop offset="100%" stopColor="#a29bfe" stopOpacity={0} /></linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ov-2)" vertical={false} />
                      <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval={interval} />
                      <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={(v) => v + "%"} domain={[0, 100]} width={isMobile ? 34 : 40} />
                      <Tooltip content={<Tip />} />
                      <Area type="monotone" dataKey="occupancy" name="Occupancy" stroke="#a29bfe" strokeWidth={2} fill="url(#occGrad)" activeDot={{ r: 4, strokeWidth: 0 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Panel>
            </>
          )}
        </div>
      )}
    </PageShell>
  )
}
