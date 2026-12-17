"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { ROLE_LABELS } from "@/constants/roles"
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from "recharts"

const fmt = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n)

const fmtShort = (n: number) =>
  n >= 100000 ? "₹" + (n / 100000).toFixed(1) + "L"
  : n >= 1000  ? "₹" + Math.round(n / 1000) + "k"
  : "₹" + n

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return "Good morning"
  if (h < 17) return "Good afternoon"
  return "Good evening"
}

function daysFromToday(dateStr: string) {
  const today = new Date(); today.setHours(0,0,0,0)
  const d = new Date(dateStr); d.setHours(0,0,0,0)
  return Math.round((d.getTime() - today.getTime()) / 86400000)
}

// ── Avatar ────────────────────────────────────────────────────────────────────
const avatarColors = [
  ["#6c5ce7","#a29bfe"],["#00b894","#55efc4"],["#74b9ff","#0984e3"],
  ["#fdcb6e","#e17055"],["#fd79a8","#e84393"],
]
function avatarColor(name: string) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  return avatarColors[Math.abs(h) % avatarColors.length]
}
function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const [from, to] = avatarColor(name)
  const initials = name.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase()
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%",
      background: "linear-gradient(135deg, " + from + ", " + to + ")",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: size * 0.36 + "px", fontWeight: 700, color: "#fff", flexShrink: 0,
    }}>{initials}</div>
  )
}

// ── Custom Tooltips ───────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      background: "var(--bg-elevated)", border: "1px solid var(--border-hover)",
      borderRadius: "10px", padding: "10px 14px", boxShadow: "var(--shadow-card)",
      minWidth: "150px",
    }}>
      <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px" }}>{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px", marginBottom: "3px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <div style={{ width: "7px", height: "7px", borderRadius: "50%", background: p.color, flexShrink: 0 }} />
            <span style={{ fontSize: "11px", color: "rgba(240,240,248,0.55)" }}>{p.name}</span>
          </div>
          <span style={{ fontFamily: '"DM Mono",monospace', fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>
            {fmt(p.value)}
          </span>
        </div>
      ))}
    </div>
  )
}

// ── SVG Icons (no lucide dependency) ─────────────────────────────────────────
const IcoRefresh = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
    <path d="M11.5 2A6 6 0 106.5 1" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
    <path d="M6.5 1L9 3.5M6.5 1L4 3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)
const IcoPlus = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
    <path d="M6.5 1v11M1 6.5h11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
)
const IcoRevenue = () => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <path d="M7.5 1v13M4.5 5h5a2.5 2.5 0 010 5H4.5M4 5H3M4 10H3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
  </svg>
)
const IcoBed = () => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <rect x="1" y="1" width="13" height="13" rx="2" stroke="currentColor" strokeWidth="1.6"/>
    <path d="M1 8.5h13M6 8.5V14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
    <circle cx="10" cy="5" r="1.2" fill="currentColor"/>
  </svg>
)
const IcoCalendar = () => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <rect x="1" y="2.5" width="13" height="11" rx="1.8" stroke="currentColor" strokeWidth="1.6"/>
    <path d="M4.5 1v3M10.5 1v3M1 7h13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
    <path d="M4.5 10.5h2M8.5 10.5h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
)
const IcoClock = () => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <circle cx="7.5" cy="7.5" r="6" stroke="currentColor" strokeWidth="1.6"/>
    <path d="M7.5 4v3.5l2.5 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)
const IcoUserPlus = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <circle cx="6" cy="5" r="2.8" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M1 13c0-2.76 2.24-5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M11 8v5M8.5 10.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
  </svg>
)
const IcoArrowRight = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
    <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)
const IcoArrowUp = () => (
  <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
    <path d="M4.5 7.5V1.5M1.5 4l3-3 3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)
const IcoArrowDown = () => (
  <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
    <path d="M4.5 1.5v6M1.5 5l3 3 3-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)
const IcoArrival = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
    <path d="M1 7l5-5M6 2h4v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M1 11h11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
  </svg>
)
const IcoDeparture = () => (
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
    <path d="M6 10l5-5M11 5H7v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M1 11h11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
  </svg>
)
const IcoInvoice = () => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <path d="M3 1.5h7l2.5 2.5v9a1 1 0 01-1 1h-8.5a1 1 0 01-1-1v-10.5a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
    <path d="M5 6h5M5 8.5h5M5 11h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
  </svg>
)
const IcoStaff = () => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <circle cx="5" cy="4.5" r="2.3" stroke="currentColor" strokeWidth="1.5"/>
    <circle cx="11" cy="5.5" r="1.8" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M1 13.5c0-2.5 1.8-4.5 4-4.5s4 2 4 4.5M9.5 9.5c1.8.1 3.2 1.6 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
)
const IcoBell = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
    <path d="M7 1.5c-2 0-3.3 1.6-3.3 3.6v2.3c0 .5-.2 1-.6 1.4l-.6.6h9l-.6-.6a2 2 0 01-.6-1.4V5.1c0-2-1.3-3.6-3.3-3.6z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/>
    <path d="M5.6 11.5a1.4 1.4 0 002.8 0" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
  </svg>
)

function Delta({ pct }: { pct: number | null }) {
  if (pct === null) return null
  const up = pct >= 0
  const color = up ? "var(--green)" : "#e17055"
  const bg = up ? "rgba(0,184,148,0.12)" : "rgba(225,112,85,0.12)"
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: "3px",
      fontSize: "10.5px", fontWeight: 700, color, background: bg,
      borderRadius: "99px", padding: "2px 6px 2px 5px", marginTop: "7px",
    }}>
      {up ? <IcoArrowUp/> : <IcoArrowDown/>}
      {Math.abs(pct)}% <span style={{ fontWeight: 500, opacity: 0.75 }}>vs yesterday</span>
    </div>
  )
}

const sectionLabelStyle: React.CSSProperties = {
  fontSize: "10px", fontWeight: 600, color: "rgba(240,240,248,0.38)",
  textTransform: "uppercase", letterSpacing: "0.55px",
}

const cardStyle: React.CSSProperties = {
  background: "var(--bg-surface)", border: "1px solid var(--border)",
  borderRadius: "12px",
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function DashboardClient() {
  const supabase = createClient()
  const { profile } = useAuth()
  const [loading, setLoading] = useState(true)
  const [isMobile, setIsMobile] = useState(false)
  const [stats, setStats] = useState({ todayRevenue: 0, occupiedRooms: 0, totalRooms: 0, checkinsToday: 0, pendingBookings: 0 })
  const [recentCheckins, setRecentCheckins] = useState<any[]>([])
  const [chartData, setChartData] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [arrivals, setArrivals] = useState<any[]>([])
  const [departures, setDepartures] = useState<any[]>([])
  const [arrivalsTab, setArrivalsTab] = useState<"in" | "out">("in")
  const [outstandingInvoices, setOutstandingInvoices] = useState<any[]>([])
  const [staffOnDuty, setStaffOnDuty] = useState<any[]>([])
  const [staffAbsent, setStaffAbsent] = useState(0)
  const [notifications, setNotifications] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [revenueDelta, setRevenueDelta] = useState<number | null>(null)
  const [occupancyDelta, setOccupancyDelta] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  useEffect(() => { fetchAll() }, [profile?.id])

  async function fetchAll() {
    setRefreshing(true)
    setLoading(true)
    try {
      const db = supabase as any
      const today = new Date().toISOString().split("T")[0]

      const days: any[] = []
      for (let i = 29; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i)
        days.push({ date: d.toISOString().split("T")[0], label: d.toLocaleDateString("en-IN",{day:"numeric",month:"short"}) })
      }
      const startDate = days[0].date

      const [
        { data: allRooms },
        { data: bookings },
        { data: recentB },
        { data: allInv },
        { data: allExp },
        { data: arrivalsB },
        { data: departuresB },
        { data: unpaidInv },
        { data: attendanceToday },
        { data: unreadNotifs },
      ] = await Promise.all([
        db.from("rooms").select("id,room_number,status,room_type_id"),
        db.from("bookings").select("status,check_in_date"),
        db.from("bookings").select("id,guest:guests(full_name),room:rooms(room_number),check_in_date,check_out_date,status,total_amount").eq("status","checked_in").order("check_in_date",{ascending:false}).limit(5),
        db.from("invoices").select("total_amount,status,payment_status,created_at").gte("created_at",startDate),
        db.from("expenses").select("amount,date").gte("date",startDate),
        db.from("bookings").select("id,guest:guests(full_name),room:rooms(room_number),check_in_date,status").eq("check_in_date",today).in("status",["pending","confirmed"]).order("check_in_date",{ascending:true}),
        db.from("bookings").select("id,guest:guests(full_name),room:rooms(room_number),check_out_date,status").eq("check_out_date",today).eq("status","checked_in").order("check_out_date",{ascending:true}),
        db.from("invoices").select("id,invoice_number,total_amount,paid_amount,balance_amount,due_date,guest:guests(full_name)").neq("payment_status","paid").order("balance_amount",{ascending:false}).limit(5),
        db.from("attendance").select("id,status,staff:staff(full_name,role)").eq("date",today),
        profile?.id
          ? db.from("notifications").select("id,title,message,type,created_at,link").eq("profile_id",profile.id).eq("is_read",false).order("created_at",{ascending:false}).limit(3)
          : Promise.resolve({ data: [] }),
      ])

      const roomCount = (allRooms || []).length
      const occupiedCount = (allRooms || []).filter((r:any)=>r.status==="occupied").length

      const filled = days.map((day) => {
        const rev = (allInv||[]).filter((i:any)=>i.created_at?.startsWith(day.date)&&(i.payment_status==="paid"||i.status==="paid")).reduce((s:number,i:any)=>s+(i.total_amount||0),0)
        const exp = (allExp||[]).filter((e:any)=>e.date===day.date).reduce((s:number,e:any)=>s+(e.amount||0),0)
        return { label: day.label, date: day.date, revenue: rev, expenses: exp, profit: rev - exp }
      })
      setChartData(filled)

      const todayRevenue = filled[filled.length-1]?.revenue || 0
      const yesterdayRevenue = filled[filled.length-2]?.revenue || 0
      setRevenueDelta(yesterdayRevenue > 0 ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100) : null)

      const todayOccPct = roomCount > 0 ? (occupiedCount / roomCount) * 100 : 0
      // approximate yesterday occupancy from bookings spanning yesterday
      const yesterday = days[days.length-2]?.date
      const yesterdayOccCount = yesterday
        ? (bookings||[]).filter((b:any)=>b.check_in_date<=yesterday && b.status!=="cancelled").length
        : 0
      const yesterdayOccPct = roomCount > 0 && yesterday ? Math.min(100, (yesterdayOccCount/roomCount)*100) : null
      setOccupancyDelta(yesterdayOccPct && yesterdayOccPct > 0 ? Math.round(todayOccPct - yesterdayOccPct) : null)

      setStats({
        todayRevenue,
        occupiedRooms: occupiedCount,
        totalRooms: roomCount,
        checkinsToday: (bookings||[]).filter((b:any)=>b.check_in_date===today).length,
        pendingBookings: (bookings||[]).filter((b:any)=>b.status==="pending").length,
      })
      setRooms(allRooms||[])
      setRecentCheckins(recentB||[])
      setArrivals(arrivalsB||[])
      setDepartures(departuresB||[])
      setOutstandingInvoices(unpaidInv||[])

      const present = (attendanceToday||[]).filter((a:any)=>a.status==="present")
      setStaffOnDuty(present)
      setStaffAbsent((attendanceToday||[]).filter((a:any)=>a.status==="absent"||a.status==="leave").length)

      setNotifications(unreadNotifs||[])
      setUnreadCount((unreadNotifs||[]).length)
    } catch(e){ console.error(e) }
    finally { setLoading(false); setRefreshing(false) }
  }

  const occupancyPct = stats.totalRooms > 0 ? Math.round((stats.occupiedRooms/stats.totalRooms)*100) : 0
  const statusCounts = rooms.reduce((acc:any,r:any)=>{ acc[r.status]=(acc[r.status]||0)+1; return acc },{})
  const firstName = profile?.full_name?.split(" ")[0] || "there"

  const p    = isMobile ? "12px" : "20px"
  const gap  = isMobile ? "10px" : "12px"
  const statCols = isMobile ? "repeat(2,1fr)" : "repeat(4,1fr)"
  const tri = isMobile ? "1fr" : "0.9fr 1.3fr 0.9fr"
  const wideSplit = isMobile ? "1fr" : "1fr 1fr"

  // ── Stat card data ──
  const statCards = [
    {
      label: "Today's Revenue",
      value: fmt(stats.todayRevenue),
      Icon: IcoRevenue,
      accent: "#00b894",
      bg: "rgba(0,184,148,0.1)",
      border: "rgba(0,184,148,0.22)",
      delta: revenueDelta,
    },
    {
      label: "Occupied Rooms",
      value: stats.occupiedRooms + "/" + stats.totalRooms,
      Icon: IcoBed,
      accent: "#a29bfe",
      bg: "rgba(162,155,254,0.1)",
      border: "rgba(162,155,254,0.22)",
      delta: occupancyDelta,
    },
    {
      label: "Check-ins Today",
      value: String(stats.checkinsToday),
      Icon: IcoCalendar,
      accent: "#74b9ff",
      bg: "rgba(116,185,255,0.1)",
      border: "rgba(116,185,255,0.22)",
      delta: null,
    },
    {
      label: "Pending",
      value: String(stats.pendingBookings),
      Icon: IcoClock,
      accent: "#fdcb6e",
      bg: "rgba(253,203,110,0.1)",
      border: "rgba(253,203,110,0.22)",
      delta: null,
    },
  ]

  if (loading) return (
    <div style={{ padding: p, overflowX: "hidden", width: "100%", boxSizing: "border-box" }}>
      <div style={{ height: "56px", marginBottom: gap, background: "rgba(255,255,255,0.03)", borderRadius: "12px" }} className="skeleton" />
      <div style={{ display:"grid", gridTemplateColumns:statCols, gap, marginBottom:gap }}>
        {[1,2,3,4].map(i=><div key={i} className="skeleton" style={{height:"96px",borderRadius:"12px"}}/>)}
      </div>
      <div className="skeleton" style={{height:"220px",borderRadius:"12px",marginBottom:gap}}/>
      <div className="skeleton" style={{height:"260px",borderRadius:"12px"}}/>
    </div>
  )

  return (
    <div style={{ overflowX: "hidden", width: "100%", boxSizing: "border-box" }}>

      {/* ── Topbar ─────────────────────────────────────────────────────────── */}
      <div style={{
        position: "sticky", top: 0,
        height: "56px",
        background: "rgba(10,10,15,0.88)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderBottom: "1px solid rgba(255,255,255,0.065)",
        zIndex: 50,
        display: "flex", alignItems: "center",
        padding: isMobile ? "0 14px" : "0 28px",
        gap: "10px",
        flexShrink: 0,
      }}>
        <div style={{ flex: 1 }}>
          <div style={{
            fontSize: isMobile ? "15px" : "16px",
            fontWeight: 600,
            color: "var(--text-primary)",
            letterSpacing: "-0.3px",
          }}>Dashboard</div>
          {!isMobile && (
            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "1px" }}>
              {new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}
            </div>
          )}
        </div>

        <button
          onClick={fetchAll}
          style={{
            height: "32px",
            padding: "0 12px",
            background: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "8px",
            color: "rgba(240,240,248,0.6)",
            fontSize: "12px",
            fontWeight: 500,
            fontFamily: '"DM Sans",sans-serif',
            cursor: "pointer",
            display: "flex", alignItems: "center", gap: "6px",
            transition: "all 150ms ease",
            opacity: refreshing ? 0.6 : 1,
          }}
          onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,0.09)";e.currentTarget.style.color="rgba(240,240,248,0.9)"}}
          onMouseLeave={e=>{e.currentTarget.style.background="rgba(255,255,255,0.05)";e.currentTarget.style.color="rgba(240,240,248,0.6)"}}
        >
          <span style={{ display:"inline-flex", animation: refreshing ? "spin 600ms linear infinite" : "none" }}>
            <IcoRefresh />
          </span>
          {!isMobile && "Refresh"}
        </button>

        <a href="/bookings" style={{
          height: "32px",
          padding: "0 14px",
          background: "var(--accent)",
          border: "none",
          borderRadius: "8px",
          color: "#fff",
          fontSize: "12px",
          fontWeight: 600,
          fontFamily: '"DM Sans",sans-serif',
          cursor: "pointer",
          display: "flex", alignItems: "center", gap: "6px",
          textDecoration: "none",
          boxShadow: "0 0 18px rgba(108,92,231,0.3)",
          transition: "all 150ms ease",
          letterSpacing: "-0.1px",
        }}
          onMouseEnter={e=>{e.currentTarget.style.background="#7d6ff0";e.currentTarget.style.boxShadow="0 0 24px rgba(108,92,231,0.45)"}}
          onMouseLeave={e=>{e.currentTarget.style.background="var(--accent)";e.currentTarget.style.boxShadow="0 0 18px rgba(108,92,231,0.3)"}}
        >
          <IcoPlus />
          {!isMobile && "New Booking"}
        </a>
      </div>

      {/* ── Page content ────────────────────────────────────────────────────── */}
      <div style={{ padding: p, maxWidth: "1400px", margin: "0 auto" }}>

        {/* ── Welcome strip ── */}
        <div style={{
          ...cardStyle,
          padding: isMobile ? "14px 16px" : "16px 22px",
          marginBottom: gap,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          gap: "12px", flexWrap: "wrap",
        }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: isMobile ? "15px" : "17px", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.3px" }}>
              {greeting()}, {firstName}
            </div>
            <div style={{ fontSize: "12px", color: "rgba(240,240,248,0.45)", marginTop: "2px" }}>
              {profile?.role ? ROLE_LABELS[profile.role as keyof typeof ROLE_LABELS] : ""} · Here&apos;s what&apos;s happening today
            </div>
          </div>
          <a href="/notifications" style={{
            display: "flex", alignItems: "center", gap: "7px",
            padding: "7px 12px", borderRadius: "99px",
            background: unreadCount > 0 ? "rgba(108,92,231,0.12)" : "rgba(255,255,255,0.05)",
            border: "1px solid " + (unreadCount > 0 ? "rgba(108,92,231,0.25)" : "rgba(255,255,255,0.08)"),
            color: unreadCount > 0 ? "var(--accent-light)" : "rgba(240,240,248,0.5)",
            textDecoration: "none", flexShrink: 0,
            transition: "all 150ms ease",
          }}>
            <IcoBell />
            <span style={{ fontSize: "12px", fontWeight: 600 }}>
              {unreadCount > 0 ? unreadCount + " unread" : "No new alerts"}
            </span>
          </a>
        </div>

        {/* ── Stat Cards ── */}
        <div style={{ display:"grid", gridTemplateColumns:statCols, gap, marginBottom:gap }}>
          {statCards.map((card) => {
            const { Icon } = card
            return (
              <div
                key={card.label}
                style={{
                  ...cardStyle,
                  padding: isMobile ? "13px 14px" : "16px 18px",
                  position: "relative",
                  overflow: "hidden",
                  transition: "border-color 150ms ease, transform 150ms ease",
                  cursor: "default",
                }}
                onMouseEnter={e=>{
                  e.currentTarget.style.borderColor = card.border
                  e.currentTarget.style.transform = "translateY(-1px)"
                }}
                onMouseLeave={e=>{
                  e.currentTarget.style.borderColor = "var(--border)"
                  e.currentTarget.style.transform = "translateY(0)"
                }}
              >
                <div style={{
                  position: "absolute", top: 0, left: 0, right: 0, height: "2px",
                  background: card.accent,
                  borderRadius: "12px 12px 0 0",
                  opacity: 0.7,
                }} />
                <div style={{
                  position: "absolute", top: 0, right: 0,
                  width: "70px", height: "70px",
                  background: "radial-gradient(circle at top right," + card.bg + ",transparent 70%)",
                  pointerEvents: "none",
                }} />

                <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between" }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{
                      fontSize: "10px", fontWeight: 600,
                      color: "rgba(240,240,248,0.38)",
                      textTransform: "uppercase", letterSpacing: "0.55px",
                      marginBottom: "7px",
                      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                    }}>
                      {card.label}
                    </div>
                    <div style={{
                      fontFamily: '"DM Mono",monospace',
                      fontSize: isMobile ? "17px" : "23px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      letterSpacing: "-0.5px",
                      lineHeight: 1.1,
                    }}>
                      {card.value}
                    </div>
                    <Delta pct={card.delta} />
                  </div>
                  <div style={{
                    width: "32px", height: "32px", borderRadius: "8px",
                    background: card.bg,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    flexShrink: 0, marginLeft: "8px",
                    color: card.accent,
                  }}>
                    <Icon />
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* ── Occupancy + Arrivals/Departures + Quick Actions ── */}
        <div style={{ display:"grid", gridTemplateColumns:tri, gap, marginBottom:gap }}>

          {/* Occupancy ring */}
          <div style={{ ...cardStyle, padding: isMobile ? "14px" : "18px" }}>
            <div style={{ ...sectionLabelStyle, marginBottom: "14px" }}>Occupancy</div>
            <div style={{ display:"flex", alignItems:"center", gap:"16px" }}>
              <div style={{ position:"relative", width:"76px", height:"76px", flexShrink:0 }}>
                <svg width="76" height="76" viewBox="0 0 76 76">
                  <circle cx="38" cy="38" r="30" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6"/>
                  <circle cx="38" cy="38" r="30" fill="none"
                    stroke="url(#occGrad)" strokeWidth="6"
                    strokeDasharray={2*Math.PI*30}
                    strokeDashoffset={2*Math.PI*30*(1-occupancyPct/100)}
                    strokeLinecap="round" transform="rotate(-90 38 38)"
                    style={{transition:"stroke-dashoffset 900ms cubic-bezier(0.4,0,0.2,1)"}}/>
                  <defs>
                    <linearGradient id="occGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#6c5ce7"/>
                      <stop offset="100%" stopColor="#a29bfe"/>
                    </linearGradient>
                  </defs>
                </svg>
                <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }}>
                  <div style={{ fontFamily:'"DM Mono",monospace', fontSize:"16px", fontWeight:700, color:"var(--text-primary)" }}>
                    {occupancyPct}%
                  </div>
                </div>
              </div>

              <div style={{ flex:1, display:"flex", flexDirection:"column", gap:"7px", minWidth: 0 }}>
                {[
                  { label:"Available",   key:"available",   color:"#00b894" },
                  { label:"Occupied",    key:"occupied",    color:"#a29bfe" },
                  { label:"Maintenance", key:"maintenance", color:"#e17055" },
                  { label:"Cleaning",    key:"cleaning",    color:"#fdcb6e" },
                ].map(s => {
                  const count = statusCounts[s.key]||0
                  return (
                    <div key={s.key} style={{ display:"flex", alignItems:"center", gap:"7px" }}>
                      <div style={{ width:"6px", height:"6px", borderRadius:"50%", background:s.color, flexShrink:0 }}/>
                      <span style={{ fontSize:"10.5px", color:"rgba(240,240,248,0.55)", flex:1, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{s.label}</span>
                      <span style={{ fontFamily:'"DM Mono",monospace', fontSize:"11px", fontWeight:500, color:"var(--text-primary)" }}>
                        {count}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Arrivals / Departures */}
          <div style={{ ...cardStyle, padding: isMobile ? "14px" : "18px" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:"12px" }}>
              <div style={sectionLabelStyle}>Today&apos;s Movement</div>
              <div style={{ display:"flex", gap:"4px", background:"rgba(255,255,255,0.05)", borderRadius:"8px", padding:"3px" }}>
                {[
                  { key:"in",  label:"Arrivals ("+arrivals.length+")" },
                  { key:"out", label:"Departures ("+departures.length+")" },
                ].map(t=>(
                  <button key={t.key} onClick={()=>setArrivalsTab(t.key as "in"|"out")}
                    style={{
                      border:"none", cursor:"pointer", fontSize:"10.5px", fontWeight:600,
                      padding:"4px 8px", borderRadius:"6px",
                      background: arrivalsTab===t.key ? "var(--accent)" : "transparent",
                      color: arrivalsTab===t.key ? "#fff" : "rgba(240,240,248,0.5)",
                      fontFamily:'"DM Sans",sans-serif', transition:"all 150ms ease",
                      whiteSpace: "nowrap",
                    }}
                  >{t.label}</button>
                ))}
              </div>
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:"1px", maxHeight: "190px", overflowY: "auto" }}>
              {(arrivalsTab==="in" ? arrivals : departures).length===0 ? (
                <div style={{ textAlign:"center", padding:"22px 0", color:"rgba(240,240,248,0.35)", fontSize:"12px" }}>
                  No {arrivalsTab==="in" ? "arrivals" : "departures"} scheduled today
                </div>
              ) : (arrivalsTab==="in" ? arrivals : departures).map((b:any)=>(
                <div key={b.id} style={{ display:"flex", alignItems:"center", gap:"9px", padding:"7px 4px", borderRadius:"8px" }}>
                  <div style={{
                    width:"26px", height:"26px", borderRadius:"7px", flexShrink:0,
                    display:"flex", alignItems:"center", justifyContent:"center",
                    background: arrivalsTab==="in" ? "rgba(0,184,148,0.12)" : "rgba(253,203,110,0.12)",
                    color: arrivalsTab==="in" ? "var(--green)" : "#fdcb6e",
                  }}>
                    {arrivalsTab==="in" ? <IcoArrival/> : <IcoDeparture/>}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:"12px", fontWeight:600, color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {b.guest?.full_name || "Unknown"}
                    </div>
                    <div style={{ fontSize:"10.5px", color:"rgba(240,240,248,0.4)", fontFamily:'"DM Mono",monospace' }}>
                      Room {b.room?.room_number || "—"}
                    </div>
                  </div>
                  <span style={{
                    fontSize:"10px", fontWeight:600, flexShrink:0,
                    color: b.status==="confirmed" || b.status==="checked_in" ? "var(--green)" : "rgba(240,240,248,0.45)",
                  }}>
                    {b.status.replace("_"," ")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Actions */}
          <div style={{ ...cardStyle, padding: isMobile ? "14px" : "18px" }}>
            <div style={{ ...sectionLabelStyle, marginBottom: "12px" }}>Quick Actions</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"7px" }}>
              {[
                { label:"New Booking",    Icon: IcoPlus,     color:"var(--accent-light)", bg:"rgba(108,92,231,0.12)", border:"rgba(108,92,231,0.2)", href:"/bookings" },
                { label:"Add Guest",      Icon: IcoUserPlus, color:"var(--green)",         bg:"rgba(0,184,148,0.1)",   border:"rgba(0,184,148,0.2)",   href:"/guests"   },
                { label:"View Rooms",     Icon: IcoBed,      color:"var(--blue)",           bg:"rgba(116,185,255,0.1)",border:"rgba(116,185,255,0.2)", href:"/rooms"    },
                { label:"Record Payment", Icon: IcoRevenue,  color:"var(--amber)",          bg:"rgba(253,203,110,0.1)",border:"rgba(253,203,110,0.2)", href:"/billing"  },
              ].map(a => {
                const { Icon } = a
                return (
                  <a
                    key={a.label}
                    href={a.href}
                    style={{
                      display:"flex", alignItems:"center", gap:"8px",
                      padding: "9px 10px",
                      borderRadius: "9px",
                      background: a.bg,
                      border: "1px solid " + a.border,
                      textDecoration: "none",
                      cursor: "pointer",
                      transition: "all 150ms ease",
                    }}
                    onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-1px)";e.currentTarget.style.borderColor=a.color}}
                    onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.borderColor=a.border}}
                  >
                    <div style={{
                      width: "24px", height: "24px", borderRadius: "6px",
                      background: "rgba(255,255,255,0.06)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      flexShrink: 0, color: a.color,
                    }}>
                      <Icon />
                    </div>
                    <div style={{ fontSize:"11px", fontWeight:600, color:"var(--text-primary)", letterSpacing:"-0.1px", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {a.label}
                    </div>
                  </a>
                )
              })}
            </div>
          </div>
        </div>

        {/* ── Revenue vs Expenses Chart ── */}
        <div style={{ ...cardStyle, padding: isMobile ? "14px" : "20px", marginBottom: gap }}>
          <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", marginBottom:"16px", flexWrap:"wrap", gap:"10px" }}>
            <div>
              <div style={sectionLabelStyle}>Revenue vs Expenses</div>
              <div style={{ fontSize:"12px", color:"rgba(240,240,248,0.45)", marginTop:"3px" }}>Last 30 days</div>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:"14px", flexWrap:"wrap" }}>
              {[
                { color:"#00b894", label:"Revenue" },
                { color:"#e17055", label:"Expenses" },
                { color:"#6c5ce7", label:"Profit" },
              ].map(l=>(
                <div key={l.label} style={{ display:"flex", alignItems:"center", gap:"5px" }}>
                  <div style={{ width:"10px", height:"3px", borderRadius:"99px", background:l.color }}/>
                  <span style={{ fontSize:"11px", color:"rgba(240,240,248,0.5)" }}>{l.label}</span>
                </div>
              ))}
              <a href="/analytics" style={{
                fontSize:"11px", color:"var(--accent-light)", textDecoration:"none", fontWeight:500,
                display:"flex", alignItems:"center", gap:"3px", opacity:0.85,
              }}>
                View full analytics <IcoArrowRight/>
              </a>
            </div>
          </div>

          <ResponsiveContainer width="100%" height={isMobile ? 160 : 220}>
            <LineChart data={chartData} margin={{ top:5, right:5, left: isMobile ? -20 : 0, bottom:0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false}/>
              <XAxis
                dataKey="label"
                tick={{ fill:"rgba(240,240,248,0.3)", fontSize: isMobile ? 9 : 11 }}
                axisLine={false} tickLine={false}
                interval={isMobile ? 9 : 4}
              />
              <YAxis
                tick={{ fill:"rgba(240,240,248,0.3)", fontSize: isMobile ? 9 : 11 }}
                axisLine={false} tickLine={false}
                tickFormatter={fmtShort}
                width={isMobile ? 32 : 44}
              />
              <Tooltip content={<CustomTooltip/>}/>
              <Line type="monotone" dataKey="revenue"  name="Revenue"  stroke="#00b894" strokeWidth={2} dot={false} activeDot={{ r:4, fill:"#00b894",  strokeWidth:0 }} />
              <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#e17055" strokeWidth={2} dot={false} activeDot={{ r:4, fill:"#e17055",  strokeWidth:0 }} />
              <Line type="monotone" dataKey="profit"   name="Profit"   stroke="#6c5ce7" strokeWidth={2} dot={false} activeDot={{ r:4, fill:"#6c5ce7",  strokeWidth:0 }} strokeDasharray="4 2" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* ── Room Map + Outstanding Invoices ── */}
        <div style={{ display:"grid", gridTemplateColumns:wideSplit, gap, marginBottom:gap }}>

          {/* Room map */}
          <div style={{ ...cardStyle, padding: isMobile ? "14px" : "18px" }}>
            <div style={{ ...sectionLabelStyle, marginBottom: "14px" }}>Room Map</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(30px,1fr))", gap:"4px" }}>
              {rooms.length===0
                ? <div style={{color:"var(--text-muted)",fontSize:"12px",gridColumn:"1/-1"}}>No rooms found</div>
                : rooms.map((r:any)=>(
                  <div
                    key={r.id}
                    title={r.room_number + " — " + r.status}
                    style={{
                      aspectRatio:"1", borderRadius:"5px",
                      background:
                        r.status==="available"   ? "rgba(0,184,148,0.8)"  :
                        r.status==="occupied"    ? "rgba(108,92,231,0.8)" :
                        r.status==="maintenance" ? "rgba(225,112,85,0.8)" :
                        r.status==="cleaning"    ? "rgba(253,203,110,0.8)" :
                        r.status==="reserved"    ? "rgba(116,185,255,0.8)" :
                        "rgba(255,255,255,0.08)",
                      display:"flex", alignItems:"center", justifyContent:"center",
                      fontSize:"7px", fontWeight:700, color:"rgba(255,255,255,0.95)",
                      fontFamily:'"DM Mono",monospace',
                      transition:"transform 150ms ease, opacity 150ms ease",
                      cursor:"default",
                    }}
                    onMouseEnter={e=>{e.currentTarget.style.transform="scale(1.15)"}}
                    onMouseLeave={e=>{e.currentTarget.style.transform="scale(1)"}}
                  >
                    {r.room_number}
                  </div>
                ))
              }
            </div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:"8px", marginTop:"14px" }}>
              {[
                {label:"Available",   color:"rgba(0,184,148,0.8)"},
                {label:"Occupied",    color:"rgba(108,92,231,0.8)"},
                {label:"Maintenance", color:"rgba(225,112,85,0.8)"},
                {label:"Cleaning",    color:"rgba(253,203,110,0.8)"},
              ].map(l=>(
                <div key={l.label} style={{ display:"flex", alignItems:"center", gap:"5px" }}>
                  <div style={{ width:"7px", height:"7px", borderRadius:"2px", background:l.color }}/>
                  <span style={{ fontSize:"10px", color:"rgba(240,240,248,0.38)" }}>{l.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Outstanding Invoices */}
          <div style={{ ...cardStyle, padding: isMobile ? "14px" : "18px" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:"14px" }}>
              <div style={sectionLabelStyle}>Outstanding Invoices</div>
              <a href="/billing" style={{ fontSize:"11px", color:"var(--accent-light)", textDecoration:"none", fontWeight:500, display:"flex", alignItems:"center", gap:"3px", opacity:0.8 }}>
                View all <IcoArrowRight/>
              </a>
            </div>
            {outstandingInvoices.length===0 ? (
              <div style={{ textAlign:"center", padding:"26px 0" }}>
                <div style={{ color:"rgba(240,240,248,0.35)" }}><IcoInvoice/></div>
                <div style={{fontSize:"12px",color:"rgba(240,240,248,0.35)",marginTop:"8px"}}>All invoices settled</div>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:"1px" }}>
                {outstandingInvoices.map((inv:any)=>{
                  const overdue = inv.due_date ? daysFromToday(inv.due_date) < 0 : false
                  return (
                    <a key={inv.id} href={"/billing/"+inv.id} style={{
                      display:"flex", alignItems:"center", gap:"10px",
                      padding:"8px 6px", borderRadius:"8px", textDecoration:"none",
                      transition:"background 130ms ease",
                    }}
                      onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,0.03)"}}
                      onMouseLeave={e=>{e.currentTarget.style.background="transparent"}}
                    >
                      <div style={{
                        width:"28px", height:"28px", borderRadius:"7px", flexShrink:0,
                        display:"flex", alignItems:"center", justifyContent:"center",
                        background: overdue ? "rgba(225,112,85,0.12)" : "rgba(253,203,110,0.12)",
                        color: overdue ? "#e17055" : "#fdcb6e",
                      }}>
                        <IcoInvoice/>
                      </div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:"12.5px", fontWeight:600, color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                          {inv.guest?.full_name || "Unknown"}
                        </div>
                        <div style={{ fontSize:"10.5px", color: overdue ? "#e17055" : "rgba(240,240,248,0.4)", fontFamily:'"DM Mono",monospace' }}>
                          {inv.due_date ? (overdue ? Math.abs(daysFromToday(inv.due_date))+"d overdue" : "Due "+fmtDate(inv.due_date)) : "No due date"}
                        </div>
                      </div>
                      <div style={{ fontFamily:'"DM Mono",monospace', fontSize:"12px", fontWeight:600, color:"var(--text-primary)", flexShrink:0 }}>
                        {fmt(inv.balance_amount || 0)}
                      </div>
                    </a>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── Recent Check-ins + Staff on Duty ── */}
        <div style={{ display:"grid", gridTemplateColumns:wideSplit, gap }}>

          {/* Recent check-ins */}
          <div style={{ ...cardStyle, padding: isMobile ? "14px" : "18px" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom: "14px" }}>
              <div style={sectionLabelStyle}>Recent Check-ins</div>
              <a href="/bookings" style={{ fontSize:"11px", color:"var(--accent-light)", textDecoration:"none", fontWeight:500, display:"flex", alignItems:"center", gap:"3px", opacity:0.8 }}>
                View all <IcoArrowRight />
              </a>
            </div>

            {recentCheckins.length===0 ? (
              <div style={{ textAlign:"center", padding:"26px 0" }}>
                <div style={{ color:"rgba(240,240,248,0.35)" }}><IcoCalendar /></div>
                <div style={{fontSize:"12px",color:"rgba(240,240,248,0.35)",marginTop:"8px"}}>No active check-ins</div>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:"1px" }}>
                {recentCheckins.map((b:any)=>(
                  <div
                    key={b.id}
                    style={{
                      display:"flex", alignItems:"center", gap:"10px",
                      padding:"8px", borderRadius:"8px",
                      transition:"background 130ms ease",
                      cursor:"default",
                    }}
                    onMouseEnter={e=>{e.currentTarget.style.background="rgba(255,255,255,0.03)"}}
                    onMouseLeave={e=>{e.currentTarget.style.background="transparent"}}
                  >
                    <Avatar name={b.guest?.full_name||"?"} size={30}/>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:"12.5px", fontWeight:600, color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                        {b.guest?.full_name||"Unknown"}
                      </div>
                      <div style={{ fontSize:"10.5px", color:"rgba(240,240,248,0.38)", fontFamily:'"DM Mono",monospace', marginTop:"1px" }}>
                        Room {b.room?.room_number} · {fmtDate(b.check_in_date)}
                      </div>
                    </div>
                    <div style={{ textAlign:"right", flexShrink:0 }}>
                      <div style={{ fontFamily:'"DM Mono",monospace', fontSize:"12px", fontWeight:600, color:"var(--text-primary)" }}>
                        {fmt(b.total_amount||0)}
                      </div>
                      <div style={{
                        fontSize:"9.5px", fontWeight:600, color:"var(--green)",
                        background:"rgba(0,184,148,0.1)",
                        border:"1px solid rgba(0,184,148,0.2)",
                        borderRadius:"99px", padding:"1px 7px", marginTop:"3px",
                        display:"inline-block",
                      }}>
                        In
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Staff on Duty */}
          <div style={{ ...cardStyle, padding: isMobile ? "14px" : "18px" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom: "14px" }}>
              <div style={sectionLabelStyle}>Staff on Duty Today</div>
              <a href="/attendance" style={{ fontSize:"11px", color:"var(--accent-light)", textDecoration:"none", fontWeight:500, display:"flex", alignItems:"center", gap:"3px", opacity:0.8 }}>
                View all <IcoArrowRight />
              </a>
            </div>

            {staffOnDuty.length===0 ? (
              <div style={{ textAlign:"center", padding:"26px 0" }}>
                <div style={{ color:"rgba(240,240,248,0.35)" }}><IcoStaff /></div>
                <div style={{fontSize:"12px",color:"rgba(240,240,248,0.35)",marginTop:"8px"}}>Attendance not marked yet</div>
              </div>
            ) : (
              <>
                <div style={{ display:"flex", flexDirection:"column", gap:"1px", maxHeight:"170px", overflowY:"auto" }}>
                  {staffOnDuty.map((a:any)=>(
                    <div key={a.id} style={{ display:"flex", alignItems:"center", gap:"10px", padding:"7px 4px" }}>
                      <Avatar name={a.staff?.full_name||"?"} size={28}/>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:"12px", fontWeight:600, color:"var(--text-primary)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                          {a.staff?.full_name||"Unknown"}
                        </div>
                        <div style={{ fontSize:"10.5px", color:"rgba(240,240,248,0.4)", textTransform:"capitalize" }}>
                          {a.staff?.role||""}
                        </div>
                      </div>
                      <div style={{
                        fontSize:"9.5px", fontWeight:600, color:"var(--green)",
                        background:"rgba(0,184,148,0.1)", border:"1px solid rgba(0,184,148,0.2)",
                        borderRadius:"99px", padding:"1px 7px", flexShrink:0,
                      }}>
                        Present
                      </div>
                    </div>
                  ))}
                </div>
                {staffAbsent > 0 && (
                  <div style={{ fontSize:"11px", color:"#e17055", marginTop:"10px", paddingTop:"10px", borderTop:"1px solid var(--border)" }}>
                    {staffAbsent} staff absent or on leave today
                  </div>
                )}
              </>
            )}
          </div>
        </div>

      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}
