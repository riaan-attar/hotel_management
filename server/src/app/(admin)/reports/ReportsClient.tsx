"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { PageShell, Panel, StatCard, EmptyState } from "@/components/admin"
import { downloadCsv, type CsvCell } from "@/lib/reports/csv"
import { addDays, dayBounds, eachDay, inr, localDate, nightOf, num, OCCUPYING, pct, tsToLocalDate } from "@/lib/reports/metrics"

type Tab = "daily" | "revenue" | "occupancy" | "expenses" | "gst"
const TABS: { id: Tab; label: string }[] = [
  { id: "daily", label: "Daily closing" },
  { id: "revenue", label: "Revenue" },
  { id: "occupancy", label: "Occupancy, ADR, RevPAR" },
  { id: "expenses", label: "Expenses" },
  { id: "gst", label: "GST / tax" },
]
const MODES = ["cash", "card", "upi", "bank_transfer", "razorpay", "complimentary"]
const MODE_LABEL: Record<string, string> = { cash: "Cash", card: "Card", upi: "UPI", bank_transfer: "Bank transfer", razorpay: "Razorpay", complimentary: "Complimentary" }
const C = { accent: "#a29bfe", green: "#00b894", red: "#e17055", amber: "#fdcb6e", blue: "#74b9ff" }
const MAX_RANGE_DAYS = 366

interface Payment { amount: number; payment_mode: string; created_at: string }
interface Stay { room_rate: number; total_nights: number; check_in_date: string; check_out_date: string; status: string }
interface Invoice { subtotal: number; tax_amount: number; total_amount: number; balance_amount: number; payment_status: string; issued_at: string | null; created_at: string }
interface Expense { amount: number; expense_date: string; payment_mode: string | null; category: { name: string } | null }

async function fetchAll<T>(build: () => any): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await build().range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return out
}

function Def({ children }: { children: React.ReactNode }) {
  return <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "10px 0 0", lineHeight: 1.5 }}>{children}</p>
}

function DataTable({ headers, rows, totals, align }: { headers: string[]; rows: CsvCell[][]; totals?: CsvCell[]; align?: ("l" | "r")[] }) {
  const cell = (v: CsvCell, i: number) => <td key={i} className={i > 0 ? "mono" : undefined} style={{ textAlign: (align?.[i] ?? (i === 0 ? "l" : "r")) === "r" ? "right" : "left", whiteSpace: "nowrap" }}>{v ?? ""}</td>
  return (
    <div className="table-wrapper">
      <table className="data-table">
        <thead><tr>{headers.map((h, i) => <th key={h} style={{ textAlign: (align?.[i] ?? (i === 0 ? "l" : "r")) === "r" ? "right" : "left" }}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, ri) => <tr key={ri}>{r.map(cell)}</tr>)}
          {totals && <tr style={{ fontWeight: 700, background: "var(--ov-1)" }}>{totals.map(cell)}</tr>}
        </tbody>
      </table>
    </div>
  )
}

const ChartBox = ({ children }: { children: React.ReactElement }) => (
  <div style={{ width: "100%", height: 280 }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
)
const axisProps = { stroke: "var(--text-muted)", fontSize: 11, tickLine: false } as const
const tipProps = { contentStyle: { background: "var(--bg-modal)", border: "1px solid var(--ov-3)", borderRadius: 8, fontSize: 12 }, labelStyle: { color: "var(--text-primary)" } }

export default function ReportsClient() {
  const db = createClient() as any
  const { profile, isLoading: authLoading } = useAuth()
  const { can } = usePermissions()
  const allowed = can(ACTIONS.EXPORT_REPORTS)

  const today = localDate()
  const [tab, setTab] = useState<Tab>("daily")
  const [date, setDate] = useState(today)
  const [from, setFrom] = useState(today.slice(0, 8) + "01")
  const [to, setTo] = useState(today)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [activeRooms, setActiveRooms] = useState(0)
  const [payments, setPayments] = useState<Payment[]>([])
  const [stays, setStays] = useState<Stay[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [dues, setDues] = useState<{ count: number; total: number }>({ count: 0, total: 0 })
  const [events, setEvents] = useState({ arrivals: 0, departures: 0, noShows: 0, cancellations: 0 })

  const rs = tab === "daily" ? date : from
  const re = tab === "daily" ? date : to
  const rangeDays = eachDay(rs, re).length
  const rangeErr = !rs || !re ? "Choose a date range." : rs > re ? "Start date must be on or before end date." : rangeDays >= MAX_RANGE_DAYS ? `Range is limited to ${MAX_RANGE_DAYS} days.` : null

  const load = useCallback(async () => {
    if (!profile?.hotel_id || !allowed || rangeErr) { setLoading(false); return }
    const hid = profile.hotel_id
    setLoading(true)
    try {
      const start = dayBounds(rs).start, end = dayBounds(re).end
      // Padded by one day each side so local-day grouping is safe regardless of timezone
      const [rooms, pay, st, inv, exp] = await Promise.all([
        db.from("rooms").select("id", { count: "exact", head: true }).eq("hotel_id", hid).eq("is_active", true),
        fetchAll<Payment>(() => db.from("payments").select("amount,payment_mode,created_at").eq("hotel_id", hid).gte("created_at", start).lt("created_at", end).order("created_at")),
        fetchAll<Stay>(() => db.from("bookings").select("room_rate,total_nights,check_in_date,check_out_date,status").eq("hotel_id", hid).in("status", OCCUPYING).lte("check_in_date", re).gt("check_out_date", rs).order("check_in_date")),
        fetchAll<Invoice>(() => db.from("invoices").select("subtotal,tax_amount,total_amount,balance_amount,payment_status,issued_at,created_at").eq("hotel_id", hid).or(`and(issued_at.gte.${start},issued_at.lt.${end}),and(issued_at.is.null,created_at.gte.${start},created_at.lt.${end})`).order("created_at")),
        fetchAll<Expense>(() => db.from("expenses").select("amount,expense_date,payment_mode,category:expense_categories(name)").eq("hotel_id", hid).gte("expense_date", rs).lte("expense_date", re).order("expense_date")),
      ])
      if (rooms.error) throw new Error(rooms.error.message)
      setActiveRooms(rooms.count ?? 0)
      setPayments(pay); setStays(st); setInvoices(inv); setExpenses(exp)

      if (tab === "daily") {
        const [dueRows, arr, dep, ns, can_] = await Promise.all([
          fetchAll<{ balance_amount: number }>(() => db.from("invoices").select("balance_amount").eq("hotel_id", hid).gt("balance_amount", 0).not("payment_status", "in", "(refunded,failed)").order("created_at")),
          db.from("bookings").select("id", { count: "exact", head: true }).eq("hotel_id", hid).eq("check_in_date", rs).in("status", OCCUPYING),
          db.from("bookings").select("id", { count: "exact", head: true }).eq("hotel_id", hid).eq("check_out_date", rs).eq("status", "checked_out"),
          db.from("bookings").select("id", { count: "exact", head: true }).eq("hotel_id", hid).eq("check_in_date", rs).eq("status", "no_show"),
          db.from("bookings").select("id", { count: "exact", head: true }).eq("hotel_id", hid).eq("status", "cancelled").gte("updated_at", start).lt("updated_at", end),
        ])
        for (const r of [arr, dep, ns, can_]) if (r.error) throw new Error(r.error.message)
        setDues({ count: dueRows.length, total: dueRows.reduce((s, r) => s + num(r.balance_amount), 0) })
        setEvents({ arrivals: arr.count ?? 0, departures: dep.count ?? 0, noShows: ns.count ?? 0, cancellations: can_.count ?? 0 })
      }
      setError(null)
    } catch (e: any) {
      setError(e.message ?? "Failed to load report")
      toast.error("Could not load the report: " + (e.message ?? "no details returned") + ". Check the date range and try again.")
    }
    setLoading(false)
  }, [profile?.hotel_id, allowed, rs, re, tab, rangeErr]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!authLoading) load() }, [authLoading, load])

  // ---- derived -----
  const days = useMemo(() => (rangeErr ? [] : eachDay(rs, re)), [rs, re, rangeErr])
  const perDay = useMemo(() => days.map((d) => {
    const collected = payments.filter((p) => p.payment_mode !== "complimentary" && tsToLocalDate(p.created_at) === d).reduce((s, p) => s + num(p.amount), 0)
    const inHouse = stays.filter((b) => nightOf(b, d))
    const roomRevenue = inHouse.reduce((s, b) => s + num(b.room_rate), 0)
    const spent = expenses.filter((e) => e.expense_date === d).reduce((s, e) => s + num(e.amount), 0)
    const sold = inHouse.length
    return { d, collected, roomRevenue, spent, net: collected - spent, sold, occ: activeRooms ? (sold / activeRooms) * 100 : 0, adr: sold ? roomRevenue / sold : 0, revpar: activeRooms ? roomRevenue / activeRooms : 0 }
  }), [days, payments, stays, expenses, activeRooms])

  const sum = (k: "collected" | "roomRevenue" | "spent" | "net" | "sold") => perDay.reduce((s, r) => s + r[k], 0)

  const dailyDay = perDay[0]
  const byMode = useMemo(() => MODES.map((m) => ({ mode: m, amount: payments.filter((p) => p.payment_mode === m).reduce((s, p) => s + num(p.amount), 0) })), [payments])
  const taxDay = invoices.filter((i) => i.payment_status !== "failed").reduce((s, i) => s + num(i.tax_amount), 0)

  const catRows = useMemo(() => {
    const m = new Map<string, { n: number; amt: number }>()
    expenses.forEach((e) => { const k = e.category?.name ?? "Uncategorised"; const c = m.get(k) ?? { n: 0, amt: 0 }; c.n++; c.amt += num(e.amount); m.set(k, c) })
    return [...m.entries()].map(([k, v]) => ({ k, ...v })).sort((a, b) => b.amt - a.amt)
  }, [expenses])
  const expTotal = catRows.reduce((s, r) => s + r.amt, 0)

  const gstRows = useMemo(() => {
    const m = new Map<string, { n: number; sub: number; tax: number; tot: number }>()
    invoices.filter((i) => i.payment_status !== "failed" && i.payment_status !== "refunded").forEach((i) => {
      const k = tsToLocalDate(i.issued_at ?? i.created_at).slice(0, 7)
      const c = m.get(k) ?? { n: 0, sub: 0, tax: 0, tot: 0 }
      c.n++; c.sub += num(i.subtotal); c.tax += num(i.tax_amount); c.tot += num(i.total_amount); m.set(k, c)
    })
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ k, ...v }))
  }, [invoices])

  const exportCsv = () => {
    const stamp = tab === "daily" ? date : `${from}_to_${to}`
    if (tab === "daily" && dailyDay) {
      const rows: CsvCell[][] = [
        ...byMode.map((b) => [`Collections - ${MODE_LABEL[b.mode]}`, b.amount]),
        ["Total collections (excl. complimentary)", dailyDay.collected], ["Room revenue accrued", dailyDay.roomRevenue], ["Tax collected (invoices issued)", taxDay],
        ["Rooms sold", dailyDay.sold], ["Active rooms", activeRooms], ["Occupancy %", dailyDay.occ.toFixed(1)], ["ADR", dailyDay.adr.toFixed(2)], ["RevPAR", dailyDay.revpar.toFixed(2)],
        ["Arrivals", events.arrivals], ["Departures", events.departures], ["No-shows", events.noShows], ["Cancellations", events.cancellations],
        ["Expenses", dailyDay.spent], ["Net cash position", dailyDay.net], ["Outstanding dues (all time)", dues.total], ["Invoices with dues", dues.count],
      ]
      return downloadCsv(`daily-closing-${stamp}.csv`, ["Metric", "Value"], rows)
    }
    if (tab === "revenue") return downloadCsv(`revenue-${stamp}.csv`, ["Date", "Collections", "Room revenue", "Expenses", "Net"], perDay.map((r) => [r.d, r.collected, r.roomRevenue, r.spent, r.net]))
    if (tab === "occupancy") return downloadCsv(`occupancy-${stamp}.csv`, ["Date", "Rooms sold", "Active rooms", "Occupancy %", "Room revenue", "ADR", "RevPAR"], perDay.map((r) => [r.d, r.sold, activeRooms, r.occ.toFixed(1), r.roomRevenue, r.adr.toFixed(2), r.revpar.toFixed(2)]))
    if (tab === "expenses") return downloadCsv(`expenses-${stamp}.csv`, ["Category", "Entries", "Amount", "Share %"], catRows.map((r) => [r.k, r.n, r.amt, expTotal ? ((r.amt / expTotal) * 100).toFixed(1) : "0.0"]))
    if (tab === "gst") return downloadCsv(`gst-${stamp}.csv`, ["Month", "Invoices", "Subtotal", "Tax", "Total"], gstRows.map((r) => [r.k, r.n, r.sub, r.tax, r.tot]))
  }

  if (authLoading) return <PageShell title="Reports"><div className="skeleton" style={{ height: 300 }} /></PageShell>
  if (!allowed) return <PageShell title="Reports"><EmptyState title="Access denied" description="Your role cannot view or export reports. Ask an admin for access." /></PageShell>

  const chartData = perDay.map((r) => ({ ...r, label: r.d.slice(5) }))
  const avgOcc = activeRooms && days.length ? (sum("sold") / (activeRooms * days.length)) * 100 : 0
  const totRev = sum("roomRevenue")

  return (
    <PageShell
      title="Reports"
      subtitle="Night audit, revenue, occupancy, expenses and GST for a date range"
      actions={<>
        {tab === "daily" && <button className="btn btn-secondary" onClick={() => window.print()} disabled={loading || !!error}>Print</button>}
        <button className="btn btn-primary" onClick={exportCsv} disabled={loading || !!error || !!rangeErr}>Export CSV</button>
      </>}
    >
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .print-area, .print-area * { visibility: visible !important; }
          .print-area { position: absolute; left: 0; top: 0; width: 100%; padding: 16px; background: #fff !important; }
          .print-area, .print-area * { color: #000 !important; background: transparent !important; border-color: #888 !important; box-shadow: none !important; }
          .no-print { display: none !important; }
        }
        .print-only { display: none; }
        @media print { .print-only { display: block !important; } }
      `}</style>

      <div className="no-print" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
        <div className="filter-tabs" role="tablist" aria-label="Report type" style={{ maxWidth: "100%" }}>
          {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={"filter-tab" + (tab === t.id ? " active" : "")} style={{ minHeight: 40 }} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>
        {tab === "daily" ? (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button className="btn btn-ghost btn-icon" aria-label="Previous day" style={{ minHeight: 40, minWidth: 40 }} onClick={() => setDate(addDays(date, -1))}>&#8249;</button>
            <input className="form-input" type="date" aria-label="Report date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: "auto", minHeight: 40 }} />
            <button className="btn btn-ghost btn-icon" aria-label="Next day" style={{ minHeight: 40, minWidth: 40 }} disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>&#8250;</button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <input className="form-input" type="date" aria-label="From date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} style={{ width: "auto", minHeight: 40 }} />
            <span style={{ color: "var(--text-muted)", fontSize: 12 }}>to</span>
            <input className="form-input" type="date" aria-label="To date" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={{ width: "auto", minHeight: 40 }} />
          </div>
        )}
      </div>

      {rangeErr ? (
        <EmptyState title="Invalid range" description={rangeErr} />
      ) : error ? (
        <EmptyState title="Could not load report" description={error} action={<button className="btn btn-secondary" onClick={load}>Retry</button>} />
      ) : loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 96 }} />)}</div>
          <div className="skeleton" style={{ height: 300 }} />
        </div>
      ) : tab === "daily" && dailyDay ? (
        <div className="print-area">
          <div className="print-only" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Daily closing report</h2>
            <div>{new Date(date + "T00:00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginBottom: 16 }}>
            <StatCard label="Collections" value={inr.format(dailyDay.collected)} accent={C.green} sub="Payments received, excl. complimentary" />
            <StatCard label="Room revenue" value={inr.format(dailyDay.roomRevenue)} accent={C.accent} sub={`${dailyDay.sold} rooms sold`} />
            <StatCard label="Occupancy" value={pct(dailyDay.occ)} accent={C.blue} sub={`ADR ${inr.format(dailyDay.adr)} · RevPAR ${inr.format(dailyDay.revpar)}`} />
            <StatCard label="Net cash position" value={inr.format(dailyDay.net)} accent={dailyDay.net >= 0 ? C.green : C.red} sub={`Expenses ${inr.format(dailyDay.spent)}`} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 14 }}>
            <Panel title="Collections by payment mode" padded>
              <DataTable headers={["Mode", "Amount"]} rows={byMode.map((b) => [MODE_LABEL[b.mode], inr.format(b.amount)])} totals={["Total (excl. complimentary)", inr.format(dailyDay.collected)]} />
              <Def>Collections: payments received on this day, grouped by payment mode. Complimentary is shown but not counted in the total.</Def>
            </Panel>
            <Panel title="Front desk movement" padded>
              <DataTable headers={["Item", "Count"]} rows={[["Arrivals", events.arrivals], ["Departures", events.departures], ["No-shows", events.noShows], ["Cancellations", events.cancellations]]} />
              <Def>Arrivals: bookings checked in or out with a check-in date of today. Departures: checked-out bookings with check-out date today. No-shows: bookings marked no-show that were due today. Cancellations: bookings cancelled today.</Def>
            </Panel>
            <Panel title="Revenue and occupancy" padded>
              <DataTable headers={["Metric", "Value"]} rows={[
                ["Room revenue accrued", inr.format(dailyDay.roomRevenue)], ["Tax collected (invoices issued)", inr.format(taxDay)],
                ["Rooms sold / active rooms", `${dailyDay.sold} / ${activeRooms}`], ["Occupancy", pct(dailyDay.occ)], ["ADR", inr.format(dailyDay.adr)], ["RevPAR", inr.format(dailyDay.revpar)],
              ]} />
              <Def>Room revenue accrued: the nightly rate of every booking in house that night (check-in date up to, not including, check-out date; status checked in or out). Occupancy = rooms sold / active rooms. ADR = room revenue / rooms sold. RevPAR = room revenue / active rooms. Tax: tax on invoices issued today, excluding failed invoices.</Def>
            </Panel>
            <Panel title="Cash position and dues" padded>
              <DataTable headers={["Item", "Amount"]} rows={[["Collections", inr.format(dailyDay.collected)], ["Expenses (expense date today)", inr.format(dailyDay.spent)], [`Outstanding dues (${dues.count} invoices)`, inr.format(dues.total)]]} totals={["Net cash position", inr.format(dailyDay.net)]} />
              <Def>Net cash position = collections minus expenses recorded for the day. Outstanding dues: current sum of invoices.balance_amount above zero (all dates, excluding refunded and failed), not limited to this day.</Def>
            </Panel>
          </div>
        </div>
      ) : tab === "revenue" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
            <StatCard label="Collections" value={inr.format(sum("collected"))} accent={C.green} />
            <StatCard label="Room revenue" value={inr.format(totRev)} accent={C.accent} />
            <StatCard label="Expenses" value={inr.format(sum("spent"))} accent={C.red} />
            <StatCard label="Net" value={inr.format(sum("net"))} accent={sum("net") >= 0 ? C.green : C.red} />
          </div>
          <Panel title="Collections vs expenses" padded>
            <ChartBox>
              <BarChart data={chartData}><CartesianGrid stroke="var(--ov-2)" vertical={false} /><XAxis dataKey="label" {...axisProps} minTickGap={16} /><YAxis {...axisProps} width={56} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} /><Tooltip {...tipProps} formatter={(v: any) => inr.format(Number(v))} /><Legend /><Bar dataKey="collected" name="Collections" fill={C.green} radius={[3, 3, 0, 0]} /><Bar dataKey="spent" name="Expenses" fill={C.red} radius={[3, 3, 0, 0]} /></BarChart>
            </ChartBox>
          </Panel>
          <Panel title="Daily revenue" padded={false}>
            <DataTable headers={["Date", "Collections", "Room revenue", "Expenses", "Net"]} rows={perDay.map((r) => [r.d, inr.format(r.collected), inr.format(r.roomRevenue), inr.format(r.spent), inr.format(r.net)])} totals={["Total", inr.format(sum("collected")), inr.format(totRev), inr.format(sum("spent")), inr.format(sum("net"))]} />
          </Panel>
          <Def>Collections: payments received that local day (excl. complimentary). Room revenue: accrued room rate per night in house. Expenses: expense amounts by expense date. Net = collections minus expenses.</Def>
        </div>
      ) : tab === "occupancy" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
            <StatCard label="Avg occupancy" value={pct(avgOcc)} accent={C.blue} />
            <StatCard label="Avg ADR" value={inr.format(sum("sold") ? totRev / sum("sold") : 0)} accent={C.accent} />
            <StatCard label="Avg RevPAR" value={inr.format(activeRooms && days.length ? totRev / (activeRooms * days.length) : 0)} accent={C.green} />
            <StatCard label="Room nights sold" value={sum("sold")} accent={C.amber} sub={`${activeRooms} active rooms`} />
          </div>
          <Panel title="Occupancy %" padded>
            <ChartBox>
              <LineChart data={chartData}><CartesianGrid stroke="var(--ov-2)" vertical={false} /><XAxis dataKey="label" {...axisProps} minTickGap={16} /><YAxis {...axisProps} width={44} domain={[0, 100]} unit="%" /><Tooltip {...tipProps} formatter={(v: any) => `${Number(v).toFixed(1)}%`} /><Line type="monotone" dataKey="occ" name="Occupancy" stroke={C.blue} strokeWidth={2} dot={false} /></LineChart>
            </ChartBox>
          </Panel>
          <Panel title="Daily occupancy, ADR and RevPAR" padded={false}>
            <DataTable headers={["Date", "Rooms sold", "Occupancy", "Room revenue", "ADR", "RevPAR"]} rows={perDay.map((r) => [r.d, r.sold, pct(r.occ), inr.format(r.roomRevenue), inr.format(r.adr), inr.format(r.revpar)])} totals={["Total / average", sum("sold"), pct(avgOcc), inr.format(totRev), inr.format(sum("sold") ? totRev / sum("sold") : 0), inr.format(activeRooms && days.length ? totRev / (activeRooms * days.length) : 0)]} />
          </Panel>
          <Def>Rooms sold: bookings (checked in or out) in-house that night. Occupancy = rooms sold / active rooms (uses the current count of active rooms). ADR = room revenue / rooms sold. RevPAR = room revenue / active rooms.</Def>
        </div>
      ) : tab === "expenses" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
            <StatCard label="Total expenses" value={inr.format(expTotal)} accent={C.red} />
            <StatCard label="Entries" value={expenses.length} accent={C.accent} />
            <StatCard label="Top category" value={catRows[0]?.k ?? "-"} accent={C.amber} sub={catRows[0] ? inr.format(catRows[0].amt) : undefined} />
          </div>
          {catRows.length === 0 ? <EmptyState title="No expenses in this range" /> : (
            <>
              <Panel title="By category" padded>
                <ChartBox>
                  <BarChart data={catRows} layout="vertical" margin={{ left: 16 }}><CartesianGrid stroke="var(--ov-2)" horizontal={false} /><XAxis type="number" {...axisProps} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} /><YAxis type="category" dataKey="k" {...axisProps} width={110} /><Tooltip {...tipProps} formatter={(v: any) => inr.format(Number(v))} /><Bar dataKey="amt" name="Amount" fill={C.red} radius={[0, 3, 3, 0]} /></BarChart>
                </ChartBox>
              </Panel>
              <Panel title="Expenses by category" padded={false}>
                <DataTable headers={["Category", "Entries", "Amount", "Share"]} rows={catRows.map((r) => [r.k, r.n, inr.format(r.amt), pct(expTotal ? (r.amt / expTotal) * 100 : 0)])} totals={["Total", expenses.length, inr.format(expTotal), "100.0%"]} />
              </Panel>
            </>
          )}
          <Def>Expenses grouped by expense category by expense date within the range. Entries without a category appear as Uncategorised.</Def>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
            <StatCard label="Taxable value" value={inr.format(gstRows.reduce((s, r) => s + r.sub, 0))} accent={C.accent} />
            <StatCard label="Tax collected" value={inr.format(gstRows.reduce((s, r) => s + r.tax, 0))} accent={C.amber} />
            <StatCard label="Invoice total" value={inr.format(gstRows.reduce((s, r) => s + r.tot, 0))} accent={C.green} />
            <StatCard label="Invoices" value={gstRows.reduce((s, r) => s + r.n, 0)} accent={C.blue} />
          </div>
          {gstRows.length === 0 ? <EmptyState title="No invoices in this range" /> : (
            <Panel title="Tax summary by month" padded={false}>
              <DataTable headers={["Month", "Invoices", "Subtotal", "Tax", "Total"]} rows={gstRows.map((r) => [r.k, r.n, inr.format(r.sub), inr.format(r.tax), inr.format(r.tot)])} totals={["Total", gstRows.reduce((s, r) => s + r.n, 0), inr.format(gstRows.reduce((s, r) => s + r.sub, 0)), inr.format(gstRows.reduce((s, r) => s + r.tax, 0)), inr.format(gstRows.reduce((s, r) => s + r.tot, 0))]} />
            </Panel>
          )}
          <Def>Invoices issued in the range (by issue date, or creation date if none), grouped by month, excluding failed and refunded. Subtotal is pre-tax, Tax is the tax charged and Total is the invoice total. Figures are not split into CGST/SGST/IGST.</Def>
        </div>
      )}
    </PageShell>
  )
}
