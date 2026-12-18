"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { useSupabaseRealtime } from "@/hooks/useSupabaseRealtime"
import { PageShell, Panel, StatCard, StatusPill, Modal, EmptyState, FilterBar } from "@/components/admin"
import {
  HK_PRIORITIES, HK_PRIORITY_LABEL, HK_PRIORITY_TONE, HK_TASK_TYPES, HK_TYPE_LABEL,
  HK_STATUS_LABEL, ROOM_STATUS_LABEL, ROOM_STATUS_TONE,
  type HousekeepingTask, type HkStatus, type HkPriority, type HkTaskType,
} from "@/types/housekeeping"

const db = createClient() as any

interface RoomRow { id: string; room_number: string; floor: number | null; status: string; room_type?: { name: string } | null }
interface StaffRow { id: string; full_name: string; role: string; profile_id: string | null }

const COLUMNS: { key: HkStatus; accent: string }[] = [
  { key: "pending", accent: "var(--amber)" },
  { key: "in_progress", accent: "var(--blue)" },
  { key: "done", accent: "var(--purple)" },
  { key: "verified", accent: "var(--green)" },
]
const PRIORITY_RANK: Record<HkPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 }

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
function startOfToday() {
  const d = new Date(); d.setHours(0, 0, 0, 0); return d
}
function age(iso: string) {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 1) return "just now"
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}
function fmtDue(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
}
function initials(name?: string | null) {
  return (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("") || "?"
}
function isMissingTable(err: any) {
  const msg = String(err?.message ?? "")
  return err?.code === "42P01" || err?.code === "PGRST205" || err?.code === "PGRST200" || /schema cache|does not exist/i.test(msg)
}

const Icon = {
  broom: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 3l-6 6" /><path d="M14 8l2 2" /><path d="M4 20l5-9 5 3-5 6z" /></svg>,
  play: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4" /></svg>,
  check: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>,
  shield: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><polyline points="9 12 11 14 15 10" /></svg>,
  alert: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>,
  plus: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>,
  search: <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>,
  clock: <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>,
}

export default function HousekeepingClient() {
  const { profile, isLoading: authLoading } = useAuth()
  const { can } = usePermissions()
  const canEdit = can(ACTIONS.EDIT_HOUSEKEEPING)
  const canVerify = canEdit && (profile?.role === "admin" || profile?.role === "manager")

  const [tasks, setTasks] = useState<HousekeepingTask[]>([])
  const [rooms, setRooms] = useState<RoomRow[]>([])
  const [staff, setStaff] = useState<StaffRow[]>([])
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [mobile, setMobile] = useState(false)
  const [tab, setTab] = useState<HkStatus>("pending")

  const [search, setSearch] = useState("")
  const [floor, setFloor] = useState("all")
  const [assignee, setAssignee] = useState("all")
  const [priority, setPriority] = useState("all")

  const [showNew, setShowNew] = useState(false)
  const [reassign, setReassign] = useState<HousekeepingTask | null>(null)
  const [reassignTo, setReassignTo] = useState("")
  const [form, setForm] = useState({ room_id: "", task_type: "cleaning" as HkTaskType, priority: "normal" as HkPriority, assigned_to: "", due_at: "", notes: "" })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const fn = () => setMobile(window.innerWidth < 768)
    fn()
    window.addEventListener("resize", fn)
    return () => window.removeEventListener("resize", fn)
  }, [])

  const hotelId = profile?.hotel_id

  const load = useCallback(async () => {
    if (!hotelId) return
    // Rooms and staff do not depend on the 006 tables.
    const [roomsRes, staffRes] = await Promise.all([
      db.from("rooms").select("id, room_number, floor, status, room_type:room_types(name)").eq("hotel_id", hotelId).eq("is_active", true).order("room_number"),
      db.from("staff").select("id, full_name, role, profile_id").eq("hotel_id", hotelId).eq("is_active", true).order("full_name"),
    ])
    if (roomsRes.error) console.error("housekeeping rooms", roomsRes.error)
    if (staffRes.error) console.error("housekeeping staff", staffRes.error)
    setRooms((roomsRes.data ?? []) as RoomRow[])
    const st = ((staffRes.data ?? []) as StaffRow[]).slice().sort((a, b) => Number(b.role === "housekeeping") - Number(a.role === "housekeeping") || a.full_name.localeCompare(b.full_name))
    setStaff(st)

    try {
      const since = startOfToday().toISOString()
      const { data, error } = await db
        .from("housekeeping_tasks")
        .select("*, room:rooms(room_number, floor, status, room_type:room_types(name)), assignee:staff!assigned_to(id, full_name)")
        .eq("hotel_id", hotelId)
        .or(`status.in.(pending,in_progress,done),updated_at.gte.${since}`)
        .order("created_at", { ascending: false })
        .limit(500)
      if (error) {
        if (isMissingTable(error)) { setMissing(true); setLoadError(null) } else { console.error("housekeeping tasks", error); setLoadError(error.message) }
      } else {
        setMissing(false); setLoadError(null)
        setTasks((data ?? []) as HousekeepingTask[])
      }
    } catch (e: any) {
      console.error("housekeeping tasks", e)
      setLoadError(e?.message ?? "Failed to load tasks")
    }
    setLoading(false)
  }, [hotelId])

  useEffect(() => { if (!authLoading) load() }, [authLoading, load])
  useEffect(() => {
    if (!hotelId) return
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [hotelId, load])

  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  useSupabaseRealtime({
    table: "housekeeping_tasks",
    filter: hotelId ? `hotel_id=eq.${hotelId}` : undefined,
    enabled: !!hotelId && !missing,
    onData: () => {
      if (debounce.current) clearTimeout(debounce.current)
      debounce.current = setTimeout(load, 400)
    },
  })

  const openRoomIds = useMemo(() => new Set(tasks.filter((t) => t.status === "pending" || t.status === "in_progress").map((t) => t.room_id)), [tasks])
  const attentionRooms = useMemo(() => rooms.filter((r) => r.status === "cleaning" && !openRoomIds.has(r.id)), [rooms, openRoomIds])
  const floors = useMemo(() => Array.from(new Set(rooms.map((r) => r.floor).filter((f): f is number => f != null))).sort((a, b) => a - b), [rooms])

  const roomCounts = useMemo(() => {
    const c: Record<string, number> = { available: 0, occupied: 0, cleaning: 0, maintenance: 0, blocked: 0 }
    rooms.forEach((r) => { c[r.status] = (c[r.status] ?? 0) + 1 })
    return c
  }, [rooms])

  const today = startOfToday().getTime()
  const stats = useMemo(() => {
    const open = tasks.filter((t) => t.status === "pending" || t.status === "in_progress")
    return {
      toClean: new Set(open.map((t) => t.room_id)).size,
      inProgress: tasks.filter((t) => t.status === "in_progress").length,
      doneToday: tasks.filter((t) => (t.status === "done" || t.status === "verified") && t.completed_at && new Date(t.completed_at).getTime() >= today).length,
      verifiedToday: tasks.filter((t) => t.status === "verified" && new Date(t.updated_at).getTime() >= today).length,
      urgent: open.filter((t) => t.priority === "urgent").length,
    }
  }, [tasks, today])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return tasks.filter((t) => {
      if (t.status === "cancelled") return false
      if (q && !(t.room?.room_number ?? "").toLowerCase().includes(q)) return false
      if (floor !== "all" && String(t.room?.floor ?? "") !== floor) return false
      if (assignee === "unassigned" ? t.assigned_to != null : assignee !== "all" && t.assigned_to !== assignee) return false
      if (priority !== "all" && t.priority !== priority) return false
      if (t.status === "verified" && new Date(t.updated_at).getTime() < today) return false
      return true
    })
  }, [tasks, search, floor, assignee, priority, today])

  const byStatus = (s: HkStatus) =>
    filtered.filter((t) => t.status === s).sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || new Date(a.created_at).getTime() - new Date(b.created_at).getTime())

  async function update(task: HousekeepingTask, patch: Record<string, unknown>, okMsg: string) {
    setBusy(task.id)
    try {
      const { error } = await db.from("housekeeping_tasks").update(patch).eq("id", task.id)
      if (error) throw error
      toast.success(okMsg)
      await load()
    } catch (e: any) {
      console.error("housekeeping update", e)
      toast.error(e?.message ?? "Update failed")
    } finally {
      setBusy(null)
    }
  }

  function start(t: HousekeepingTask) {
    const patch: Record<string, unknown> = { status: "in_progress" }
    if (!t.assigned_to) {
      const mine = staff.find((s) => s.profile_id === profile?.id)
      if (mine) patch.assigned_to = mine.id
    }
    update(t, patch, `Room ${t.room?.room_number ?? ""} started`)
  }

  async function createTask(input: { room_id: string; task_type: HkTaskType; priority: HkPriority; assigned_to: string | null; due_at: string | null; notes: string | null }) {
    if (!hotelId || !profile) return false
    const { error } = await db.from("housekeeping_tasks").insert({ ...input, hotel_id: hotelId, created_by: profile.id })
    if (error) {
      console.error("housekeeping insert", error)
      toast.error(error.message)
      return false
    }
    toast.success("Task created")
    await load()
    return true
  }

  async function submitNew() {
    if (!form.room_id) { toast.error("Select a room"); return }
    setSaving(true)
    const ok = await createTask({
      room_id: form.room_id,
      task_type: form.task_type,
      priority: form.priority,
      assigned_to: form.assigned_to || null,
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      notes: form.notes.trim() || null,
    })
    setSaving(false)
    if (ok) {
      setShowNew(false)
      setForm({ room_id: "", task_type: "cleaning", priority: "normal", assigned_to: "", due_at: "", notes: "" })
    }
  }

  async function quickCreate(r: RoomRow) {
    setBusy(r.id)
    await createTask({ room_id: r.id, task_type: "cleaning", priority: "high", assigned_to: null, due_at: null, notes: null })
    setBusy(null)
  }

  async function submitReassign() {
    if (!reassign) return
    await update(reassign, { assigned_to: reassignTo || null }, "Assignee updated")
    setReassign(null)
  }

  const staffSelectOptions = (
    <>
      <option value="">Unassigned</option>
      {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>)}
    </>
  )

  function renderCard(t: HousekeepingTask) {
    const overdue = t.due_at && new Date(t.due_at).getTime() < Date.now() && (t.status === "pending" || t.status === "in_progress")
    const isBusy = busy === t.id
    const open = t.status === "pending" || t.status === "in_progress"
    return (
      <div key={t.id} className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 9, borderLeft: `3px solid ${t.priority === "urgent" ? "var(--red)" : t.priority === "high" ? "var(--amber)" : "var(--border)"}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>Room {t.room?.room_number ?? "?"}</div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
              {t.room?.floor != null ? `Floor ${t.room.floor}` : "Floor n/a"}{t.room?.room_type?.name ? ` · ${t.room.room_type.name}` : ""}
            </div>
          </div>
          <StatusPill tone={HK_PRIORITY_TONE[t.priority]}>{HK_PRIORITY_LABEL[t.priority]}</StatusPill>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          <StatusPill tone="purple">{HK_TYPE_LABEL[t.task_type]}</StatusPill>
          {t.due_at && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: overdue ? "var(--red)" : "var(--text-secondary)" }}>
              {Icon.clock} Due {fmtDue(t.due_at)}{overdue ? " (overdue)" : ""}
            </span>
          )}
        </div>
        {t.notes && <div style={{ fontSize: 12, color: "var(--text-secondary)", overflowWrap: "anywhere" }}>{t.notes}</div>}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span className="avatar avatar-sm" style={{ background: t.assignee ? "var(--accent-bg, rgba(108,92,231,0.18))" : "rgba(255,255,255,0.06)", color: t.assignee ? "var(--accent-light)" : "var(--text-muted)" }} aria-hidden="true">{t.assignee ? initials(t.assignee.full_name) : "?"}</span>
            <span style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.assignee?.full_name ?? "Unassigned"}</span>
          </div>
          <span style={{ fontSize: 11, color: "var(--text-muted)", flexShrink: 0 }}>{age(t.created_at)}</span>
        </div>
        {canEdit && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {t.status === "pending" && <button className="btn btn-primary btn-sm" style={{ minHeight: mobile ? 44 : undefined }} disabled={isBusy} onClick={() => start(t)}>Start</button>}
            {t.status === "in_progress" && <button className="btn btn-primary btn-sm" style={{ minHeight: mobile ? 44 : undefined }} disabled={isBusy} onClick={() => update(t, { status: "done" }, `Room ${t.room?.room_number ?? ""} marked done`)}>Mark done</button>}
            {t.status === "done" && canVerify && <button className="btn btn-primary btn-sm" style={{ minHeight: mobile ? 44 : undefined }} disabled={isBusy} onClick={() => update(t, { status: "verified" }, "Task verified")}>Verify</button>}
            {t.status === "done" && !canVerify && <span style={{ fontSize: 11, color: "var(--text-muted)", alignSelf: "center" }}>Awaiting manager verification</span>}
            {open && (
              <>
                <button className="btn btn-secondary btn-sm" style={{ minHeight: mobile ? 44 : undefined }} disabled={isBusy} onClick={() => { setReassign(t); setReassignTo(t.assigned_to ?? "") }}>Reassign</button>
                <select
                  aria-label={`Priority for room ${t.room?.room_number ?? ""}`}
                  className="form-select"
                  style={{ width: "auto", padding: "5px 28px 5px 10px", fontSize: 12, minHeight: mobile ? 44 : undefined }}
                  value={t.priority}
                  disabled={isBusy}
                  onChange={(e) => update(t, { priority: e.target.value }, "Priority updated")}
                >
                  {HK_PRIORITIES.map((p) => <option key={p} value={p}>{HK_PRIORITY_LABEL[p]}</option>)}
                </select>
                <button className="btn btn-ghost btn-sm" style={{ minHeight: mobile ? 44 : undefined, color: "var(--red)" }} disabled={isBusy} onClick={() => { if (window.confirm(`Cancel the task for room ${t.room?.room_number ?? ""}?`)) update(t, { status: "cancelled" }, "Task cancelled") }}>Cancel</button>
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  const newTaskButton = canEdit ? (
    <button className="btn btn-primary" onClick={() => setShowNew(true)} disabled={missing}>{Icon.plus} New task</button>
  ) : undefined

  if (!loading && missing) {
    return (
      <PageShell title="Housekeeping" subtitle="Room cleaning tasks and status">
        <EmptyState
          icon={Icon.broom}
          title="Housekeeping is being set up"
          description="The housekeeping tables have not been created in the database yet. Once the latest migration is applied, tasks will appear here automatically."
          action={<button className="btn btn-secondary" onClick={() => { setLoading(true); load() }}>Check again</button>}
        />
      </PageShell>
    )
  }

  return (
    <PageShell title="Housekeeping" subtitle="Room cleaning tasks, assignments and verification" actions={newTaskButton}>
      {loadError && (
        <div role="alert" style={{ marginBottom: 14, padding: "10px 14px", borderRadius: 10, background: "var(--red-bg)", border: "1px solid var(--red-border)", color: "var(--red)", fontSize: 13 }}>
          Could not load tasks: {loadError}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
        <StatCard label="Rooms to clean" value={loading ? "-" : stats.toClean} icon={Icon.broom} accent="var(--amber)" />
        <StatCard label="In progress" value={loading ? "-" : stats.inProgress} icon={Icon.play} accent="var(--blue)" />
        <StatCard label="Done today" value={loading ? "-" : stats.doneToday} icon={Icon.check} accent="var(--purple)" />
        <StatCard label="Verified today" value={loading ? "-" : stats.verifiedToday} icon={Icon.shield} accent="var(--green)" />
        <StatCard label="Urgent" value={loading ? "-" : stats.urgent} icon={Icon.alert} accent="var(--red)" />
      </div>

      <Panel title="Room status" subtitle={`${rooms.length} active rooms`} style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {Object.keys(ROOM_STATUS_LABEL).map((s) => (
            <div key={s} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", borderRadius: 10, background: "rgba(255,255,255,0.04)", border: "1px solid var(--border)" }}>
              <StatusPill tone={ROOM_STATUS_TONE[s]}>{ROOM_STATUS_LABEL[s]}</StatusPill>
              <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>{roomCounts[s] ?? 0}</span>
            </div>
          ))}
        </div>
      </Panel>

      {attentionRooms.length > 0 && (
        <Panel title="Rooms needing attention" subtitle="Marked as cleaning but no open task" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {attentionRooms.map((r) => (
              <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px 8px 12px", borderRadius: 10, background: "var(--amber-bg)", border: "1px solid var(--amber-border)" }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>Room {r.room_number}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{r.floor != null ? `Floor ${r.floor}` : "Floor n/a"}</div>
                </div>
                {canEdit && <button className="btn btn-primary btn-sm" style={{ minHeight: mobile ? 44 : undefined }} disabled={busy === r.id} onClick={() => quickCreate(r)}>Create task</button>}
              </div>
            ))}
          </div>
        </Panel>
      )}

      <FilterBar>
        <div className="search-wrap">
          {Icon.search}
          <input className="search-input" placeholder="Search room number" aria-label="Search room number" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="form-select" aria-label="Filter by floor" style={{ width: "auto", minWidth: 120 }} value={floor} onChange={(e) => setFloor(e.target.value)}>
          <option value="all">All floors</option>
          {floors.map((f) => <option key={f} value={String(f)}>Floor {f}</option>)}
        </select>
        <select className="form-select" aria-label="Filter by assignee" style={{ width: "auto", minWidth: 150 }} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="all">All assignees</option>
          <option value="unassigned">Unassigned</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
        <select className="form-select" aria-label="Filter by priority" style={{ width: "auto", minWidth: 130 }} value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="all">All priorities</option>
          {HK_PRIORITIES.map((p) => <option key={p} value={p}>{HK_PRIORITY_LABEL[p]}</option>)}
        </select>
      </FilterBar>

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 260, borderRadius: 14 }} />)}
        </div>
      ) : mobile ? (
        <>
          <div className="filter-tabs" role="tablist" style={{ marginBottom: 12 }}>
            {COLUMNS.map((c) => (
              <button key={c.key} role="tab" aria-selected={tab === c.key} className={"filter-tab" + (tab === c.key ? " active" : "")} style={{ minHeight: 44 }} onClick={() => setTab(c.key)}>
                {HK_STATUS_LABEL[c.key]} <span className="tab-count">{byStatus(c.key).length}</span>
              </button>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {byStatus(tab).length === 0 ? <EmptyState title={`No ${HK_STATUS_LABEL[tab].toLowerCase()} tasks`} description="Nothing here right now." /> : byStatus(tab).map(renderCard)}
          </div>
        </>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, alignItems: "start" }}>
          {COLUMNS.map((c) => {
            const items = byStatus(c.key)
            return (
              <section key={c.key} aria-label={HK_STATUS_LABEL[c.key]} style={{ background: "rgba(255,255,255,0.02)", border: "1px solid var(--border)", borderRadius: 14, padding: 10, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 4px 10px" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: c.accent }} />
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{HK_STATUS_LABEL[c.key]}</span>
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: "auto" }}>{items.length}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {items.length === 0 ? <div style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center", padding: "20px 0" }}>No tasks</div> : items.map(renderCard)}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <Modal
        open={showNew}
        onClose={() => setShowNew(false)}
        title="New housekeeping task"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setShowNew(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={submitNew} disabled={saving}>{saving ? "Saving..." : "Create task"}</button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="hk-room">Room</label>
            <select id="hk-room" className="form-select" value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value })}>
              <option value="">Select a room</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number}{r.floor != null ? ` (Floor ${r.floor})` : ""} - {ROOM_STATUS_LABEL[r.status] ?? r.status}</option>)}
            </select>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="hk-type">Type</label>
              <select id="hk-type" className="form-select" value={form.task_type} onChange={(e) => setForm({ ...form, task_type: e.target.value as HkTaskType })}>
                {HK_TASK_TYPES.map((t) => <option key={t} value={t}>{HK_TYPE_LABEL[t]}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="hk-prio">Priority</label>
              <select id="hk-prio" className="form-select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as HkPriority })}>
                {HK_PRIORITIES.map((p) => <option key={p} value={p}>{HK_PRIORITY_LABEL[p]}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="hk-assignee">Assignee</label>
            <select id="hk-assignee" className="form-select" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>{staffSelectOptions}</select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="hk-due">Due</label>
            <input id="hk-due" type="datetime-local" className="form-input" min={`${localDate()}T00:00`} value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="hk-notes">Notes</label>
            <textarea id="hk-notes" className="form-textarea" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Special instructions" />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!reassign}
        onClose={() => setReassign(null)}
        title={`Reassign room ${reassign?.room?.room_number ?? ""}`}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setReassign(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={submitReassign}>Save</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label" htmlFor="hk-reassign">Assign to</label>
          <select id="hk-reassign" className="form-select" value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>{staffSelectOptions}</select>
        </div>
      </Modal>
    </PageShell>
  )
}
