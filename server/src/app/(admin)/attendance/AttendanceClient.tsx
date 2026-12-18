"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { EmptyState, FilterBar, PageShell, Panel, StatCard, StatusPill } from "@/components/admin"

const db = createClient() as any

const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d) }
const addDays = (s: string, n: number) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d) }
const fmtLong = (s: string) => parseYmd(s).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
const fmtMonth = (s: string) => parseYmd(s).toLocaleDateString("en-IN", { month: "long", year: "numeric" })
const monthBounds = (s: string) => {
  const d = parseYmd(s)
  return { start: ymd(new Date(d.getFullYear(), d.getMonth(), 1)), end: ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }
}
const timeVal = (iso: string | null) => {
  if (!iso) return ""
  const d = new Date(iso)
  return pad(d.getHours()) + ":" + pad(d.getMinutes())
}
const combine = (date: string, time: string) => {
  if (!time) return null
  const [h, m] = time.split(":").map(Number)
  const d = parseYmd(date)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}
const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v)
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

type Status = "present" | "absent" | "half_day" | "leave" | "holiday"
const STATUSES: Status[] = ["present", "absent", "half_day", "leave", "holiday"]
const META: Record<Status, { label: string; short: string; tone: "green" | "red" | "amber" | "blue" | "gray"; color: string }> = {
  present: { label: "Present", short: "P", tone: "green", color: "var(--green)" },
  absent: { label: "Absent", short: "A", tone: "red", color: "var(--red)" },
  half_day: { label: "Half day", short: "HD", tone: "amber", color: "var(--amber)" },
  leave: { label: "Leave", short: "L", tone: "blue", color: "var(--blue)" },
  holiday: { label: "Holiday", short: "H", tone: "gray", color: "var(--text-muted)" },
}

type Counts = Record<Status, number>
interface StaffRow { id: string; full_name: string; employee_code: string; role: string; department: string | null; is_active: boolean }
interface AttRow { id?: string; staff_id: string; date: string; status: Status; check_in: string | null; check_out: string | null; notes: string | null }

const IcoChevL = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M9 2.5L4.5 7 9 11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
const IcoChevR = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M5 2.5L9.5 7 5 11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
const IcoDownload = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1.5v8M3.5 6.5L7 10l3.5-3.5M2 12.5h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
const IcoCheckAll = () => <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M1.5 7.5l3 3 5-6M7.5 10.5l1 .5 4-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
const IcoSearch = () => <svg className="search-icon" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" /><path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
const IcoClock = () => <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="7" stroke="currentColor" strokeWidth="1.5" /><path d="M9 5v4l2.5 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>

const AV = ["#6c5ce7", "#00b894", "#0984e3", "#e17055", "#e84393", "#a29bfe"]
function Av({ name }: { name: string }) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  const c = AV[Math.abs(h) % AV.length]
  const ini = name.split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase()
  return <div className="avatar avatar-lg" style={{ background: c + "26", color: c, border: "1px solid " + c + "55" }}>{ini}</div>
}

export default function AttendanceClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const canMark = can(ACTIONS.MARK_ATTENDANCE)
  const canExport = can(ACTIONS.EXPORT_ATTENDANCE)

  const todayStr = useMemo(() => ymd(new Date()), [])
  const [date, setDate] = useState(todayStr)
  const [view, setView] = useState<"daily" | "monthly">("daily")
  const [isMobile, setIsMobile] = useState(false)
  const [loading, setLoading] = useState(true)
  const [staff, setStaff] = useState<StaffRow[]>([])
  const [records, setRecords] = useState<AttRow[]>([]) // daily: this date; monthly: whole month
  const [busy, setBusy] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [search, setSearch] = useState("")
  const [deptFilter, setDeptFilter] = useState("all")

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const { start: mStart, end: mEnd } = useMemo(() => monthBounds(date), [date])
  const rangeFrom = view === "monthly" ? mStart : date
  const rangeTo = view === "monthly" ? mEnd : date

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    setLoading(true)
    try {
      const [s, a] = await Promise.all([
        db.from("staff").select("id, full_name, employee_code, role, department, is_active").eq("hotel_id", profile.hotel_id).eq("is_active", true).order("full_name"),
        db.from("attendance").select("id, staff_id, date, status, check_in, check_out, notes").eq("hotel_id", profile.hotel_id).gte("date", rangeFrom).lte("date", rangeTo).limit(5000),
      ])
      if (s.error) toast.error("Could not load staff: " + s.error.message)
      if (a.error) toast.error("Could not load attendance: " + a.error.message)
      setStaff((s.data as StaffRow[]) || [])
      setRecords((a.data as AttRow[]) || [])
    } catch (e: any) {
      toast.error("Could not load attendance: " + (e?.message || "no details returned") + ". Refresh to try again.")
    } finally {
      setLoading(false)
    }
  }, [profile?.hotel_id, rangeFrom, rangeTo])

  useEffect(() => { load() }, [load])

  const departments = useMemo(() => Array.from(new Set(staff.map((s) => s.department).filter(Boolean) as string[])).sort(), [staff])

  const visibleStaff = useMemo(() => {
    const q = search.trim().toLowerCase()
    return staff.filter((s) => {
      if (deptFilter !== "all" && s.department !== deptFilter) return false
      if (!q) return true
      return s.full_name.toLowerCase().includes(q) || s.employee_code.toLowerCase().includes(q)
    })
  }, [staff, search, deptFilter])

  const dayMap = useMemo(() => {
    const m: Record<string, AttRow> = {}
    records.filter((r) => r.date === date).forEach((r) => { m[r.staff_id] = r })
    return m
  }, [records, date])

  const summary = useMemo(() => {
    const c: Counts = { present: 0, absent: 0, half_day: 0, leave: 0, holiday: 0 }
    staff.forEach((s) => { const r = dayMap[s.id]; if (r) c[r.status] += 1 })
    const marked = Object.values(c).reduce((a, b) => a + b, 0)
    return { ...c, notMarked: staff.length - marked }
  }, [staff, dayMap])

  const monthly = useMemo(() => {
    const by: Record<string, Counts> = {}
    records.forEach((r) => { (by[r.staff_id] ||= { present: 0, absent: 0, half_day: 0, leave: 0, holiday: 0 })[r.status]++ })
    const days = parseYmd(mEnd).getDate()
    return visibleStaff.map((s) => {
      const c: Counts = by[s.id] || { present: 0, absent: 0, half_day: 0, leave: 0, holiday: 0 }
      const worked = c.present + c.half_day * 0.5
      const marked = c.present + c.absent + c.half_day + c.leave + c.holiday
      return { staff: s, ...c, worked, marked, days }
    })
  }, [records, visibleStaff, mEnd])

  // upsert a single staff/date record
  const upsertOne = async (staffId: string, patch: Partial<AttRow> & { status: Status }) => {
    if (!profile?.hotel_id) return false
    const payload = {
      hotel_id: profile.hotel_id, staff_id: staffId, date, marked_by: profile.id,
      check_in: null as string | null, check_out: null as string | null, notes: null as string | null,
      ...patch,
    }
    const { error } = await db.from("attendance").upsert(payload, { onConflict: "hotel_id,staff_id,date" })
    if (error) { toast.error("Could not save attendance: " + error.message); return false }
    return true
  }

  const setStatus = async (s: StaffRow, status: Status) => {
    if (!canMark) return
    const existing = dayMap[s.id]
    if (existing?.status === status) return
    setBusy(s.id)
    const keepTimes = status === "present" || status === "half_day"
    const nowIso = date === todayStr ? new Date().toISOString() : combine(date, "09:00")
    const ok = await upsertOne(s.id, {
      status,
      check_in: keepTimes ? existing?.check_in ?? nowIso : null,
      check_out: keepTimes ? existing?.check_out ?? null : null,
      notes: existing?.notes ?? null,
    })
    setBusy(null)
    if (ok) load()
  }

  const setTime = async (s: StaffRow, field: "check_in" | "check_out", time: string) => {
    const existing = dayMap[s.id]
    if (!canMark || !existing) return
    setBusy(s.id)
    const ok = await upsertOne(s.id, {
      status: existing.status,
      check_in: field === "check_in" ? combine(date, time) : existing.check_in,
      check_out: field === "check_out" ? combine(date, time) : existing.check_out,
      notes: existing.notes,
    })
    setBusy(null)
    if (ok) load()
  }

  const checkOutNow = async (s: StaffRow) => {
    const existing = dayMap[s.id]
    if (!canMark || !existing) return
    setBusy(s.id)
    const ok = await upsertOne(s.id, { status: existing.status, check_in: existing.check_in, check_out: new Date().toISOString(), notes: existing.notes })
    setBusy(null)
    if (ok) { toast.success(s.full_name + " checked out"); load() }
  }

  const markAllPresent = async () => {
    if (!profile?.hotel_id || !canMark) return
    const targets = visibleStaff.filter((s) => !dayMap[s.id])
    if (!targets.length) return toast("Everyone is already marked")
    setBulkBusy(true)
    const nowIso = date === todayStr ? new Date().toISOString() : combine(date, "09:00")
    const { error } = await db.from("attendance").upsert(
      targets.map((s) => ({ hotel_id: profile.hotel_id, staff_id: s.id, date, status: "present", check_in: nowIso, marked_by: profile.id })),
      { onConflict: "hotel_id,staff_id,date" }
    )
    setBulkBusy(false)
    if (error) return toast.error("Could not mark attendance: " + error.message)
    toast.success("Marked " + targets.length + " staff present")
    load()
  }

  const exportCsv = () => {
    if (!canExport) return
    if (!monthly.length) return toast.error("No attendance records to export for this month")
    const head = ["Employee code", "Name", "Department", "Present", "Half day", "Absent", "Leave", "Holiday", "Days worked", "Days marked"]
    const lines = [head.join(",")].concat(
      monthly.map((m) => [m.staff.employee_code, m.staff.full_name, m.staff.department || "", m.present, m.half_day, m.absent, m.leave, m.holiday, m.worked, m.marked].map(csvCell).join(","))
    )
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "attendance_" + mStart.slice(0, 7) + ".csv"
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Exported attendance for " + fmtMonth(date))
  }

  const nav = (dir: -1 | 1) => {
    if (view === "daily") setDate(addDays(date, dir))
    else { const d = parseYmd(date); d.setMonth(d.getMonth() + dir, 1); setDate(ymd(d)) }
  }

  const statusButtons = (s: StaffRow) => {
    const cur = dayMap[s.id]?.status
    return (
      <div role="group" aria-label={"Attendance status for " + s.full_name} style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        {STATUSES.map((st) => {
          const active = cur === st
          const m = META[st]
          return (
            <button
              key={st}
              type="button"
              aria-pressed={active}
              disabled={!canMark || busy === s.id}
              onClick={() => setStatus(s, st)}
              title={m.label}
              style={{
                minHeight: isMobile ? 44 : 32, minWidth: isMobile ? 44 : 38, padding: "0 10px", borderRadius: 8, cursor: canMark ? "pointer" : "default",
                fontSize: 12, fontWeight: 600, fontFamily: "inherit",
                border: "1px solid " + (active ? m.color : "var(--border)"),
                background: active ? "var(--ov-3)" : "transparent",
                color: active ? m.color : "var(--text-secondary)",
                opacity: busy === s.id ? 0.5 : 1,
              }}
            >
              {isMobile ? m.short : m.label}
            </button>
          )
        })}
      </div>
    )
  }

  const timeInputs = (s: StaffRow) => {
    const r = dayMap[s.id]
    const enabled = canMark && !!r && (r.status === "present" || r.status === "half_day")
    if (!r || !(r.status === "present" || r.status === "half_day")) return <span style={{ color: "var(--text-muted)", fontSize: 12 }}>-</span>
    return (
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
          In
          <input type="time" className="form-input mono" style={{ width: 112, padding: "6px 8px", minHeight: isMobile ? 44 : undefined }} disabled={!enabled} value={timeVal(r.check_in)} onChange={(e) => setTime(s, "check_in", e.target.value)} aria-label={"Check in time for " + s.full_name} />
        </label>
        <label style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4 }}>
          Out
          <input type="time" className="form-input mono" style={{ width: 112, padding: "6px 8px", minHeight: isMobile ? 44 : undefined }} disabled={!enabled} value={timeVal(r.check_out)} onChange={(e) => setTime(s, "check_out", e.target.value)} aria-label={"Check out time for " + s.full_name} />
        </label>
        {enabled && !r.check_out && date === todayStr && (
          <button className="btn btn-secondary btn-sm" style={{ minHeight: isMobile ? 44 : undefined }} onClick={() => checkOutNow(s)}>Check out now</button>
        )}
      </div>
    )
  }

  const titleLabel = view === "daily" ? fmtLong(date) : fmtMonth(date)
  const isCurrent = view === "daily" ? date === todayStr : date.slice(0, 7) === todayStr.slice(0, 7)

  return (
    <PageShell
      title="Attendance"
      subtitle={view === "daily" ? "Check-in and check-out times for each staff member, by day" : "Days present, absent and on leave for each staff member, by month"}
      actions={
        <>
          <Link href="/staff" className="btn btn-secondary btn-sm">Staff</Link>
          {canExport && <button className="btn btn-secondary btn-sm" onClick={exportCsv}><IcoDownload /> Export month</button>}
          {canMark && view === "daily" && (
            <button className="btn btn-primary btn-sm" onClick={markAllPresent} disabled={bulkBusy || loading}><IcoCheckAll /> {bulkBusy ? "Marking..." : "Mark all present"}</button>
          )}
        </>
      }
    >
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button className="btn btn-secondary btn-icon-lg" onClick={() => nav(-1)} aria-label={view === "daily" ? "Previous day" : "Previous month"}><IcoChevL /></button>
          <input
            type="date" className="form-input" aria-label="Select date" style={{ width: "auto" }}
            value={date} max={todayStr} onChange={(e) => e.target.value && setDate(e.target.value)}
          />
          <button className="btn btn-secondary btn-icon-lg" onClick={() => nav(1)} aria-label={view === "daily" ? "Next day" : "Next month"}><IcoChevR /></button>
          <button className="btn btn-secondary btn-sm" onClick={() => setDate(todayStr)} disabled={isCurrent}>Today</button>
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, flex: 1, minWidth: 180 }}>{titleLabel}</div>
        <div className="filter-tabs" role="tablist" aria-label="View">
          <button role="tab" aria-selected={view === "daily"} className={"filter-tab" + (view === "daily" ? " active" : "")} onClick={() => setView("daily")}>Daily</button>
          <button role="tab" aria-selected={view === "monthly"} className={"filter-tab" + (view === "monthly" ? " active" : "")} onClick={() => setView("monthly")}>Monthly</button>
        </div>
      </div>

      {view === "daily" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14, marginBottom: 18 }}>
          <StatCard label="Present" value={summary.present} accent="var(--green)" sub={"of " + staff.length + " staff"} />
          <StatCard label="Absent" value={summary.absent} accent="var(--red)" />
          <StatCard label="On leave" value={summary.leave + summary.holiday} accent="var(--blue)" sub={summary.holiday ? summary.holiday + " holiday" : undefined} />
          <StatCard label="Half day" value={summary.half_day} accent="var(--amber)" />
          <StatCard label="Not marked" value={summary.notMarked} icon={<IcoClock />} accent="var(--accent)" />
        </div>
      )}

      <FilterBar>
        <select className="form-select" aria-label="Filter by department" style={{ width: "auto", minWidth: 170 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="all">All departments</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <div className="search-wrap">
          <IcoSearch />
          <input className="search-input" placeholder="Search staff" aria-label="Search staff" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </FilterBar>

      <Panel padded={false}>
        {loading ? (
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56 }} />)}
          </div>
        ) : visibleStaff.length === 0 ? (
          <EmptyState
            title={staff.length ? "No staff match" : "No active staff"}
            description={staff.length ? "Try a different search or department." : "Add a staff member on the Staff page, then mark attendance here."}
            icon={<IcoClock />}
            action={!staff.length ? <Link href="/staff" className="btn btn-primary btn-sm">Go to staff</Link> : undefined}
          />
        ) : view === "daily" ? (
          isMobile ? (
            <div>
              {visibleStaff.map((s) => (
                <div key={s.id} style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
                    <Av name={s.full_name} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <Link href={"/staff/" + s.id} style={{ fontWeight: 600, fontSize: 14, color: "var(--text-primary)", textDecoration: "none" }}>{s.full_name}</Link>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{s.employee_code}{s.department ? " - " + s.department : ""}</div>
                    </div>
                    {dayMap[s.id] ? <StatusPill tone={META[dayMap[s.id].status].tone}>{META[dayMap[s.id].status].label}</StatusPill> : <StatusPill tone="gray">Not marked</StatusPill>}
                  </div>
                  {statusButtons(s)}
                  <div style={{ marginTop: 10 }}>{timeInputs(s)}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead><tr><th>Employee</th><th>Status</th><th>Mark</th><th>Check in / out</th></tr></thead>
                <tbody>
                  {visibleStaff.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                          <Av name={s.full_name} />
                          <div>
                            <Link href={"/staff/" + s.id} style={{ fontWeight: 600, color: "var(--text-primary)", textDecoration: "none" }}>{s.full_name}</Link>
                            <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{s.employee_code}{s.department ? " - " + s.department : ""}</div>
                          </div>
                        </div>
                      </td>
                      <td>{dayMap[s.id] ? <StatusPill tone={META[dayMap[s.id].status].tone}>{META[dayMap[s.id].status].label}</StatusPill> : <StatusPill tone="gray">Not marked</StatusPill>}</td>
                      <td>{statusButtons(s)}</td>
                      <td>{timeInputs(s)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : isMobile ? (
          <div>
            {monthly.map((m) => (
              <div key={m.staff.id} style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
                  <Av name={m.staff.full_name} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{m.staff.full_name}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{m.staff.employee_code}</div>
                  </div>
                  <div className="mono" style={{ fontWeight: 600 }}>{m.worked}<span style={{ color: "var(--text-muted)", fontWeight: 400 }}> / {m.days}</span></div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <StatusPill tone="green">P {m.present}</StatusPill>
                  <StatusPill tone="amber">HD {m.half_day}</StatusPill>
                  <StatusPill tone="red">A {m.absent}</StatusPill>
                  <StatusPill tone="blue">L {m.leave}</StatusPill>
                  <StatusPill tone="gray">H {m.holiday}</StatusPill>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th><th style={{ textAlign: "center" }}>Present</th><th style={{ textAlign: "center" }}>Half day</th>
                  <th style={{ textAlign: "center" }}>Absent</th><th style={{ textAlign: "center" }}>Leave</th><th style={{ textAlign: "center" }}>Holiday</th>
                  <th style={{ textAlign: "right" }}>Days worked</th><th style={{ minWidth: 140 }}>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {monthly.map((m) => (
                  <tr key={m.staff.id}>
                    <td>
                      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                        <Av name={m.staff.full_name} />
                        <div>
                          <Link href={"/staff/" + m.staff.id} style={{ fontWeight: 600, color: "var(--text-primary)", textDecoration: "none" }}>{m.staff.full_name}</Link>
                          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{m.staff.employee_code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="mono" style={{ textAlign: "center", color: "var(--green)" }}>{m.present}</td>
                    <td className="mono" style={{ textAlign: "center", color: "var(--amber)" }}>{m.half_day}</td>
                    <td className="mono" style={{ textAlign: "center", color: "var(--red)" }}>{m.absent}</td>
                    <td className="mono" style={{ textAlign: "center", color: "var(--blue)" }}>{m.leave}</td>
                    <td className="mono" style={{ textAlign: "center", color: "var(--text-muted)" }}>{m.holiday}</td>
                    <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>{m.worked} / {m.days}</td>
                    <td>
                      <div style={{ height: 6, borderRadius: 99, background: "var(--ov-2)" }} aria-label={m.marked + " of " + m.days + " days marked"}>
                        <div style={{ height: "100%", width: Math.min(100, (m.marked / m.days) * 100) + "%", borderRadius: 99, background: "var(--accent)" }} />
                      </div>
                      <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 3 }}>{m.marked} days marked</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </PageShell>
  )
}
