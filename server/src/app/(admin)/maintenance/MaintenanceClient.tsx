"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { useSupabaseRealtime } from "@/hooks/useSupabaseRealtime"
import { PageShell, StatCard, StatusPill, Modal, EmptyState, FilterBar } from "@/components/admin"
import {
  MAINT_CATEGORIES, MAINT_CATEGORY_LABEL, MAINT_NEXT_STATUS, MAINT_PRIORITIES, MAINT_PRIORITY_LABEL,
  MAINT_PRIORITY_TONE, MAINT_STATUSES, MAINT_STATUS_LABEL, MAINT_STATUS_TONE,
  type MaintenanceRequest, type MaintStatus, type MaintPriority, type MaintCategory,
} from "@/types/maintenance"

const db = createClient() as any
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })

interface RoomRow { id: string; room_number: string; floor: number | null; status: string }
interface StaffRow { id: string; full_name: string; role: string }

const PRIORITY_RANK: Record<MaintPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 }

const EMPTY_FORM = {
  title: "", description: "", category: "general" as MaintCategory, priority: "medium" as MaintPriority,
  room_id: "", blocks_room: false, assigned_to: "", cost: "",
}

function fmtDateTime(iso: string | null) {
  if (!iso) return "-"
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
}
function age(iso: string) {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (m < 60) return `${Math.max(m, 1)}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}
function isMissingTable(err: any) {
  const msg = String(err?.message ?? "")
  return err?.code === "42P01" || err?.code === "PGRST205" || err?.code === "PGRST200" || /schema cache|does not exist/i.test(msg)
}
const isActive = (s: MaintStatus) => s === "open" || s === "in_progress"

const svg = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const
const Icon = {
  wrench: <svg {...svg}><path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z" /></svg>,
  play: <svg {...svg}><polygon points="6 4 20 12 6 20 6 4" /></svg>,
  alert: <svg {...svg}><path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>,
  check: <svg {...svg}><polyline points="20 6 9 17 4 12" /></svg>,
  coin: <svg {...svg}><circle cx="12" cy="12" r="9" /><path d="M9 9.5c0-1 1.3-2 3-2s3 .8 3 2-1.3 1.8-3 2.5-3 1.2-3 2.5 1.3 2 3 2 3-1 3-2" /></svg>,
  plus: <svg {...svg} width={16} height={16} strokeWidth={2.2}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>,
  search: <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>,
  list: <svg {...svg} width={15} height={15}><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>,
  board: <svg {...svg} width={15} height={15}><rect x="3" y="3" width="7" height="18" rx="1" /><rect x="14" y="3" width="7" height="11" rx="1" /></svg>,
}

export default function MaintenanceClient() {
  const { profile, isLoading: authLoading } = useAuth()
  const { can } = usePermissions()
  const canEdit = can(ACTIONS.EDIT_MAINTENANCE)
  const canDelete = profile?.role === "admin" || profile?.role === "manager"

  const [items, setItems] = useState<MaintenanceRequest[]>([])
  const [rooms, setRooms] = useState<RoomRow[]>([])
  const [staff, setStaff] = useState<StaffRow[]>([])
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [mobile, setMobile] = useState(false)
  const [view, setView] = useState<"list" | "board">("list")

  const [statusTab, setStatusTab] = useState<"all" | MaintStatus>("all")
  const [search, setSearch] = useState("")
  const [fPriority, setFPriority] = useState("all")
  const [fCategory, setFCategory] = useState("all")
  const [fRoom, setFRoom] = useState("all")
  const [fAssignee, setFAssignee] = useState("all")

  const [editing, setEditing] = useState<MaintenanceRequest | "new" | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [detail, setDetail] = useState<MaintenanceRequest | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const fn = () => setMobile(window.innerWidth < 768)
    fn()
    window.addEventListener("resize", fn)
    return () => window.removeEventListener("resize", fn)
  }, [])

  const hotelId = profile?.hotel_id

  const load = useCallback(async () => {
    if (!hotelId) return
    const [roomsRes, staffRes] = await Promise.all([
      db.from("rooms").select("id, room_number, floor, status").eq("hotel_id", hotelId).eq("is_active", true).order("room_number"),
      db.from("staff").select("id, full_name, role").eq("hotel_id", hotelId).eq("is_active", true).order("full_name"),
    ])
    if (roomsRes.error) console.error("maintenance rooms", roomsRes.error)
    if (staffRes.error) console.error("maintenance staff", staffRes.error)
    setRooms((roomsRes.data ?? []) as RoomRow[])
    setStaff((staffRes.data ?? []) as StaffRow[])

    try {
      const { data, error } = await db
        .from("maintenance_requests")
        .select("*, room:rooms(room_number, floor), assignee:staff!assigned_to(id, full_name)")
        .eq("hotel_id", hotelId)
        .order("created_at", { ascending: false })
        .limit(1000)
      if (error) {
        if (isMissingTable(error)) { setMissing(true); setLoadError(null) } else { console.error("maintenance load", error); setLoadError(error.message) }
      } else {
        setMissing(false); setLoadError(null)
        const rows = (data ?? []) as MaintenanceRequest[]
        setItems(rows)
        setDetail((d) => (d ? rows.find((r) => r.id === d.id) ?? null : d))
      }
    } catch (e: any) {
      console.error("maintenance load", e)
      setLoadError(e?.message ?? "Failed to load requests")
    }
    setLoading(false)
  }, [hotelId])

  useEffect(() => { if (!authLoading) load() }, [authLoading, load])

  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  useSupabaseRealtime({
    table: "maintenance_requests",
    filter: hotelId ? `hotel_id=eq.${hotelId}` : undefined,
    enabled: !!hotelId && !missing,
    onData: () => {
      if (debounce.current) clearTimeout(debounce.current)
      debounce.current = setTimeout(load, 400)
    },
  })

  const stats = useMemo(() => {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    let resolvedMonth = 0
    let cost = 0
    items.forEach((r) => {
      if ((r.status === "resolved" || r.status === "closed") && r.resolved_at && new Date(r.resolved_at).getTime() >= monthStart) {
        resolvedMonth++
        cost += Number(r.cost ?? 0)
      }
    })
    return {
      open: items.filter((r) => r.status === "open").length,
      inProgress: items.filter((r) => r.status === "in_progress").length,
      urgent: items.filter((r) => isActive(r.status) && r.priority === "urgent").length,
      resolvedMonth,
      cost,
    }
  }, [items])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items
      .filter((r) => {
        if (statusTab !== "all" && r.status !== statusTab) return false
        if (fPriority !== "all" && r.priority !== fPriority) return false
        if (fCategory !== "all" && r.category !== fCategory) return false
        if (fRoom !== "all" && r.room_id !== fRoom) return false
        if (fAssignee === "unassigned" ? r.assigned_to != null : fAssignee !== "all" && r.assigned_to !== fAssignee) return false
        if (q && !(`${r.title} ${r.description ?? ""} ${r.room?.room_number ?? ""}`.toLowerCase().includes(q))) return false
        return true
      })
      .sort((a, b) => {
        const act = Number(isActive(b.status)) - Number(isActive(a.status))
        if (act) return act
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      })
  }, [items, statusTab, search, fPriority, fCategory, fRoom, fAssignee])

  const tabCount = (s: "all" | MaintStatus) => (s === "all" ? items.length : items.filter((r) => r.status === s).length)

  // ----- room blocking helpers -----
  async function blockRoom(roomId: string) {
    const { data: room } = await db.from("rooms").select("status").eq("id", roomId).maybeSingle()
    if (room?.status === "occupied") { toast.warning("Room is occupied, so its status was left as is. Block it after the guest checks out."); return }
    if (room?.status === "maintenance") return
    const { error } = await db.from("rooms").update({ status: "maintenance" }).eq("id", roomId)
    if (error) { console.error("block room", error); toast.error(`Could not mark room under maintenance: ${error.message}`) }
  }
  async function releaseRoom(roomId: string) {
    const { count, error: cErr } = await db
      .from("maintenance_requests")
      .select("id", { count: "exact", head: true })
      .eq("room_id", roomId).eq("blocks_room", true).in("status", ["open", "in_progress"])
    if (cErr) { console.error("release room", cErr); return }
    if ((count ?? 0) > 0) return
    const { error } = await db.from("rooms").update({ status: "available" }).eq("id", roomId).eq("status", "maintenance")
    if (error) { console.error("release room", error); toast.error(`Could not release room: ${error.message}`) }
  }

  function openNew() { setForm(EMPTY_FORM); setEditing("new") }
  function openEdit(r: MaintenanceRequest) {
    setForm({
      title: r.title, description: r.description ?? "", category: r.category, priority: r.priority,
      room_id: r.room_id ?? "", blocks_room: r.blocks_room, assigned_to: r.assigned_to ?? "", cost: r.cost != null ? String(r.cost) : "",
    })
    setDetail(null)
    setEditing(r)
  }

  async function save() {
    if (!hotelId || !profile || !editing) return
    if (!form.title.trim()) { toast.error("Enter a title for the request"); return }
    const cost = form.cost.trim() === "" ? null : Number(form.cost)
    if (cost != null && (!Number.isFinite(cost) || cost < 0)) { toast.error("Enter a valid cost"); return }
    if (form.blocks_room && !form.room_id) { toast.error("Select a room to block it"); return }
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        category: form.category,
        priority: form.priority,
        room_id: form.room_id || null,
        blocks_room: form.blocks_room,
        assigned_to: form.assigned_to || null,
        cost,
      }
      let status: MaintStatus = "open"
      let oldRoom: string | null = null
      if (editing === "new") {
        const { error } = await db.from("maintenance_requests").insert({ ...payload, hotel_id: hotelId, reported_by: profile.id })
        if (error) throw error
      } else {
        status = editing.status
        oldRoom = editing.room_id
        const { error } = await db.from("maintenance_requests").update(payload).eq("id", editing.id)
        if (error) throw error
      }
      if (payload.blocks_room && payload.room_id && isActive(status)) await blockRoom(payload.room_id)
      if (oldRoom && (oldRoom !== payload.room_id || !payload.blocks_room)) await releaseRoom(oldRoom)
      toast.success(editing === "new" ? "Request created" : "Request updated")
      setEditing(null)
      await load()
    } catch (e: any) {
      console.error("maintenance save", e)
      toast.error(e?.message ?? "Could not save the request. Try again.")
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(r: MaintenanceRequest, next: MaintStatus) {
    setBusy(true)
    try {
      const patch: Record<string, unknown> = { status: next }
      if (next === "resolved") patch.resolved_at = new Date().toISOString()
      if (next === "open" || next === "in_progress") patch.resolved_at = null
      const { error } = await db.from("maintenance_requests").update(patch).eq("id", r.id)
      if (error) throw error
      if (r.room_id && r.blocks_room) {
        if (!isActive(next)) await releaseRoom(r.room_id)
        else await blockRoom(r.room_id)
      }
      toast.success(`Marked ${MAINT_STATUS_LABEL[next].toLowerCase()}`)
      await load()
    } catch (e: any) {
      console.error("maintenance status", e)
      toast.error(e?.message ?? "Could not update the request. Try again.")
    } finally {
      setBusy(false)
    }
  }

  async function remove(r: MaintenanceRequest) {
    if (!window.confirm(`Delete request "${r.title}"? This cannot be undone.`)) return
    setBusy(true)
    try {
      const { error } = await db.from("maintenance_requests").delete().eq("id", r.id)
      if (error) throw error
      if (r.room_id && r.blocks_room && isActive(r.status)) await releaseRoom(r.room_id)
      toast.success("Request deleted")
      setDetail(null)
      await load()
    } catch (e: any) {
      console.error("maintenance delete", e)
      toast.error(e?.message ?? "Could not delete the request. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const touch = mobile ? 44 : undefined

  function actionButtons(r: MaintenanceRequest) {
    if (!canEdit) return null
    const next = MAINT_NEXT_STATUS[r.status]
    return (
      <>
        {next && (
          <button className="btn btn-primary btn-sm" style={{ minHeight: touch }} disabled={busy} onClick={(e) => { e.stopPropagation(); changeStatus(r, next) }}>
            {next === "in_progress" ? "Start work" : next === "resolved" ? "Mark resolved" : "Close"}
          </button>
        )}
        {(r.status === "resolved" || r.status === "closed") && (
          <button className="btn btn-secondary btn-sm" style={{ minHeight: touch }} disabled={busy} onClick={(e) => { e.stopPropagation(); changeStatus(r, "open") }}>Reopen</button>
        )}
      </>
    )
  }

  function renderCard(r: MaintenanceRequest) {
    return (
      <div
        key={r.id}
        className="panel"
        role="button"
        tabIndex={0}
        onClick={() => setDetail(r)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDetail(r) } }}
        style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8, cursor: "pointer", borderLeft: `3px solid ${r.priority === "urgent" ? "var(--red)" : r.priority === "high" ? "var(--amber)" : "var(--border)"}` }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", overflowWrap: "anywhere" }}>{r.title}</div>
          <StatusPill tone={MAINT_PRIORITY_TONE[r.priority]}>{MAINT_PRIORITY_LABEL[r.priority]}</StatusPill>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: 12, color: "var(--text-secondary)" }}>
          <StatusPill tone={MAINT_STATUS_TONE[r.status]}>{MAINT_STATUS_LABEL[r.status]}</StatusPill>
          <span>{MAINT_CATEGORY_LABEL[r.category]}</span>
          {r.room && <span>· Room {r.room.room_number}</span>}
          {r.blocks_room && isActive(r.status) && <StatusPill tone="red">Room blocked</StatusPill>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)" }}>
          <span>{r.assignee?.full_name ?? "Unassigned"}</span>
          <span>{age(r.created_at)} old{r.cost != null ? ` · ${inr.format(Number(r.cost))}` : ""}</span>
        </div>
        {canEdit && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{actionButtons(r)}</div>}
      </div>
    )
  }

  if (!loading && missing) {
    return (
      <PageShell title="Maintenance" subtitle="Repair requests and room blocks">
        <EmptyState
          icon={Icon.wrench}
          title="Maintenance is not set up yet"
          description="The maintenance tables are missing from the database. Apply the latest migration, then reload this page."
          action={<button className="btn btn-secondary" onClick={() => { setLoading(true); load() }}>Check again</button>}
        />
      </PageShell>
    )
  }

  const tabs: ("all" | MaintStatus)[] = ["all", ...MAINT_STATUSES]
  const isEmpty = filtered.length === 0

  return (
    <PageShell
      title="Maintenance"
      subtitle="Repair requests, room blocks and costs"
      actions={canEdit ? <button className="btn btn-primary" onClick={openNew}>{Icon.plus} New request</button> : undefined}
    >
      {loadError && (
        <div role="alert" style={{ marginBottom: 14, padding: "10px 14px", borderRadius: 10, background: "var(--red-bg)", border: "1px solid var(--red-border)", color: "var(--red)", fontSize: 13 }}>
          Could not load requests: {loadError}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
        <StatCard label="Open" value={loading ? "-" : stats.open} icon={Icon.wrench} accent="var(--amber)" />
        <StatCard label="In progress" value={loading ? "-" : stats.inProgress} icon={Icon.play} accent="var(--blue)" />
        <StatCard label="Urgent" value={loading ? "-" : stats.urgent} icon={Icon.alert} accent="var(--red)" />
        <StatCard label="Resolved this month" value={loading ? "-" : stats.resolvedMonth} icon={Icon.check} accent="var(--green)" />
        <StatCard label="Cost this month" value={loading ? "-" : inr.format(stats.cost)} icon={Icon.coin} accent="var(--purple)" />
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
        <div className="filter-tabs" role="tablist" style={{ flex: "1 1 auto", minWidth: 0 }}>
          {tabs.map((s) => (
            <button key={s} role="tab" aria-selected={statusTab === s} className={"filter-tab" + (statusTab === s ? " active" : "")} style={{ minHeight: touch }} onClick={() => setStatusTab(s)}>
              {s === "all" ? "All" : MAINT_STATUS_LABEL[s]} <span className="tab-count">{tabCount(s)}</span>
            </button>
          ))}
        </div>
        {!mobile && (
          <div className="filter-tabs" role="group" aria-label="View">
            <button className={"filter-tab" + (view === "list" ? " active" : "")} aria-pressed={view === "list"} onClick={() => setView("list")}>{Icon.list} List</button>
            <button className={"filter-tab" + (view === "board" ? " active" : "")} aria-pressed={view === "board"} onClick={() => setView("board")}>{Icon.board} Board</button>
          </div>
        )}
      </div>

      <FilterBar>
        <div className="search-wrap">
          {Icon.search}
          <input className="search-input" placeholder="Search title, description or room" aria-label="Search requests" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="form-select" aria-label="Filter by priority" style={{ width: "auto", minWidth: 130 }} value={fPriority} onChange={(e) => setFPriority(e.target.value)}>
          <option value="all">All priorities</option>
          {MAINT_PRIORITIES.map((p) => <option key={p} value={p}>{MAINT_PRIORITY_LABEL[p]}</option>)}
        </select>
        <select className="form-select" aria-label="Filter by category" style={{ width: "auto", minWidth: 130 }} value={fCategory} onChange={(e) => setFCategory(e.target.value)}>
          <option value="all">All categories</option>
          {MAINT_CATEGORIES.map((c) => <option key={c} value={c}>{MAINT_CATEGORY_LABEL[c]}</option>)}
        </select>
        <select className="form-select" aria-label="Filter by room" style={{ width: "auto", minWidth: 120 }} value={fRoom} onChange={(e) => setFRoom(e.target.value)}>
          <option value="all">All rooms</option>
          {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number}</option>)}
        </select>
        <select className="form-select" aria-label="Filter by assignee" style={{ width: "auto", minWidth: 140 }} value={fAssignee} onChange={(e) => setFAssignee(e.target.value)}>
          <option value="all">All assignees</option>
          <option value="unassigned">Unassigned</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
      </FilterBar>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 52, borderRadius: 10 }} />)}
        </div>
      ) : isEmpty ? (
        <EmptyState
          icon={Icon.wrench}
          title={items.length === 0 ? "No maintenance requests" : "No requests match your filters"}
          description={items.length === 0 ? "Add a request with the New request button." : "Clear a filter or the search to see more."}
          action={items.length === 0 && canEdit ? <button className="btn btn-primary" onClick={openNew}>{Icon.plus} New request</button> : undefined}
        />
      ) : mobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{filtered.map(renderCard)}</div>
      ) : view === "board" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, alignItems: "start" }}>
          {MAINT_STATUSES.map((s) => {
            const col = filtered.filter((r) => r.status === s)
            return (
              <section key={s} aria-label={MAINT_STATUS_LABEL[s]} style={{ background: "var(--ov-1)", border: "1px solid var(--border)", borderRadius: 14, padding: 10, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 4px 10px" }}>
                  <StatusPill tone={MAINT_STATUS_TONE[s]}>{MAINT_STATUS_LABEL[s]}</StatusPill>
                  <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: "auto" }}>{col.length}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {col.length === 0 ? <div style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center", padding: "20px 0" }}>None</div> : col.map(renderCard)}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Request</th><th>Room</th><th>Category</th><th>Priority</th><th>Status</th><th>Assignee</th><th>Cost</th><th>Age</th>{canEdit && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} onClick={() => setDetail(r)} style={{ cursor: "pointer" }}>
                  <td style={{ maxWidth: 280 }}>
                    <button className="btn-ghost" style={{ background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", color: "var(--text-primary)", fontWeight: 600, fontSize: 13, fontFamily: "inherit", overflowWrap: "anywhere" }} onClick={(e) => { e.stopPropagation(); setDetail(r) }}>{r.title}</button>
                    {r.blocks_room && isActive(r.status) && <div style={{ marginTop: 3 }}><StatusPill tone="red">Room blocked</StatusPill></div>}
                  </td>
                  <td>{r.room ? `Room ${r.room.room_number}` : "-"}</td>
                  <td>{MAINT_CATEGORY_LABEL[r.category]}</td>
                  <td><StatusPill tone={MAINT_PRIORITY_TONE[r.priority]}>{MAINT_PRIORITY_LABEL[r.priority]}</StatusPill></td>
                  <td><StatusPill tone={MAINT_STATUS_TONE[r.status]}>{MAINT_STATUS_LABEL[r.status]}</StatusPill></td>
                  <td>{r.assignee?.full_name ?? "Unassigned"}</td>
                  <td className="mono">{r.cost != null ? inr.format(Number(r.cost)) : "-"}</td>
                  <td>{age(r.created_at)}</td>
                  {canEdit && <td><div style={{ display: "flex", gap: 6 }}>{actionButtons(r)}</div></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / edit */}
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New maintenance request" : "Edit request"}
        size="lg"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : editing === "new" ? "Create request" : "Save changes"}</button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="mt-title">Title</label>
            <input id="mt-title" className="form-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. AC not cooling" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="mt-desc">Description</label>
            <textarea id="mt-desc" className="form-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 12 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="mt-cat">Category</label>
              <select id="mt-cat" className="form-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as MaintCategory })}>
                {MAINT_CATEGORIES.map((c) => <option key={c} value={c}>{MAINT_CATEGORY_LABEL[c]}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="mt-prio">Priority</label>
              <select id="mt-prio" className="form-select" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as MaintPriority })}>
                {MAINT_PRIORITIES.map((p) => <option key={p} value={p}>{MAINT_PRIORITY_LABEL[p]}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="mt-room">Room (optional)</label>
              <select id="mt-room" className="form-select" value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value, blocks_room: e.target.value ? form.blocks_room : false })}>
                <option value="">No specific room</option>
                {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.room_number}{r.floor != null ? ` (Floor ${r.floor})` : ""}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="mt-assignee">Assignee</label>
              <select id="mt-assignee" className="form-select" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>
                <option value="">Unassigned</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="mt-cost">Cost (INR)</label>
              <input id="mt-cost" type="number" min="0" step="0.01" inputMode="decimal" className="form-input" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="0" />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 10, alignSelf: "end", minHeight: 44, cursor: form.room_id ? "pointer" : "not-allowed", opacity: form.room_id ? 1 : 0.5, fontSize: 13, color: "var(--text-secondary)" }}>
              <input type="checkbox" checked={form.blocks_room} disabled={!form.room_id} onChange={(e) => setForm({ ...form, blocks_room: e.target.checked })} style={{ width: 18, height: 18, accentColor: "var(--accent)" }} />
              Block room from sale while open
            </label>
          </div>
        </div>
      </Modal>

      {/* Detail */}
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail?.title ?? "Request"}
        size="lg"
        footer={
          detail ? (
            <>
              {canEdit && canDelete && <button className="btn btn-danger" disabled={busy} onClick={() => remove(detail)}>Delete</button>}
              {canEdit && <button className="btn btn-secondary" onClick={() => openEdit(detail)}>Edit</button>}
              {actionButtons(detail)}
            </>
          ) : undefined
        }
      >
        {detail && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <StatusPill tone={MAINT_STATUS_TONE[detail.status]}>{MAINT_STATUS_LABEL[detail.status]}</StatusPill>
              <StatusPill tone={MAINT_PRIORITY_TONE[detail.priority]}>{MAINT_PRIORITY_LABEL[detail.priority]}</StatusPill>
              <StatusPill tone="purple">{MAINT_CATEGORY_LABEL[detail.category]}</StatusPill>
              {detail.blocks_room && isActive(detail.status) && <StatusPill tone="red">Room blocked</StatusPill>}
            </div>
            {detail.description && <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{detail.description}</p>}
            <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, margin: 0 }}>
              {[
                ["Room", detail.room ? `Room ${detail.room.room_number}${detail.room.floor != null ? `, Floor ${detail.room.floor}` : ""}` : "None"],
                ["Assignee", detail.assignee?.full_name ?? "Unassigned"],
                ["Cost", detail.cost != null ? inr.format(Number(detail.cost)) : "Not recorded"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="form-label">{k}</dt>
                  <dd style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-primary)" }}>{v}</dd>
                </div>
              ))}
            </dl>
            <div>
              <div className="form-label" style={{ marginBottom: 8 }}>Timeline</div>
              <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                {[
                  { label: "Reported", at: detail.created_at, color: "var(--amber)" },
                  detail.updated_at !== detail.created_at ? { label: "Last updated", at: detail.updated_at, color: "var(--blue)" } : null,
                  detail.resolved_at ? { label: "Resolved", at: detail.resolved_at, color: "var(--green)" } : null,
                ].filter(Boolean).map((e: any) => (
                  <li key={e.label} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13 }}>
                    <span style={{ width: 8, height: 8, borderRadius: "50%", background: e.color, flexShrink: 0 }} />
                    <span style={{ color: "var(--text-primary)", minWidth: 90 }}>{e.label}</span>
                    <span style={{ color: "var(--text-muted)" }}>{fmtDateTime(e.at)}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </Modal>
    </PageShell>
  )
}
