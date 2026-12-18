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

type RStatus = "available" | "occupied" | "cleaning" | "maintenance" | "blocked"
const STATUSES: RStatus[] = ["available", "occupied", "cleaning", "maintenance", "blocked"]
const META: Record<RStatus, { label: string; tone: PillTone; color: string }> = {
  available: { label: "Available", tone: "green", color: "var(--green)" },
  occupied: { label: "Occupied", tone: "blue", color: "var(--blue)" },
  cleaning: { label: "Cleaning", tone: "amber", color: "var(--amber)" },
  maintenance: { label: "Maintenance", tone: "red", color: "var(--red)" },
  blocked: { label: "Blocked", tone: "gray", color: "var(--text-muted)" },
}

function localISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const fmt = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short" })

const I = {
  search: <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>,
  plus: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 5v14M5 12h14" /></svg>,
  bed: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /></svg>,
  grid: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></svg>,
  list: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>,
  edit: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>,
}

interface RoomForm { room_number: string; floor: string; room_type_id: string; notes: string; is_active: boolean }
const emptyForm: RoomForm = { room_number: "", floor: "1", room_type_id: "", notes: "", is_active: true }

export default function RoomsClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const [rooms, setRooms] = useState<any[]>([])
  const [types, setTypes] = useState<any[]>([])
  const [bookings, setBookings] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [view, setView] = useState<"grid" | "list">("grid")
  const [filter, setFilter] = useState<"all" | RStatus>("all")
  const [q, setQ] = useState("")
  const [mobile, setMobile] = useState(false)
  const [modal, setModal] = useState<{ id: string | null } | null>(null)
  const [form, setForm] = useState<RoomForm>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    const on = () => setMobile(window.innerWidth < 768)
    on()
    window.addEventListener("resize", on)
    return () => window.removeEventListener("resize", on)
  }, [])

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    const hid = profile.hotel_id
    const today = localISO()
    const [r, t, b] = await Promise.all([
      db.from("rooms").select("*, room_type:room_types(id, name, base_price)").eq("hotel_id", hid).order("room_number"),
      db.from("room_types").select("id, name, base_price").eq("hotel_id", hid).eq("is_active", true).order("name"),
      db.from("bookings").select("id, room_id, status, check_in_date, check_out_date, guest:guests(id, full_name)")
        .eq("hotel_id", hid).in("status", ["pending", "confirmed", "checked_in"]).gte("check_out_date", today).order("check_in_date"),
    ])
    if (r.error) { setLoadError(r.error.message); toast.error("Could not load rooms: " + r.error.message) } else { setLoadError(null); setRooms(r.data || []) }
    if (t.error) toast.error("Could not load room types: " + t.error.message); else setTypes(t.data || [])
    if (b.error) toast.error("Could not load bookings: " + b.error.message); else setBookings(b.data || [])
    setLoading(false)
  }, [profile?.hotel_id])

  useEffect(() => { load() }, [load])

  // per-room current guest and next arrival
  const occupancy = useMemo(() => {
    const map: Record<string, { current?: any; next?: any }> = {}
    bookings.forEach((b) => {
      const e = (map[b.room_id] ||= {})
      if (b.status === "checked_in") e.current = b
      else if (!e.next) e.next = b
    })
    return map
  }, [bookings])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rooms.length }
    rooms.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1 })
    return c
  }, [rooms])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return rooms.filter((r) => {
      if (filter !== "all" && r.status !== filter) return false
      if (!s) return true
      return r.room_number.toLowerCase().includes(s) || (r.room_type?.name || "").toLowerCase().includes(s) ||
        (occupancy[r.id]?.current?.guest?.full_name || "").toLowerCase().includes(s)
    })
  }, [rooms, filter, q, occupancy])

  const byFloor = useMemo(() => {
    const m = new Map<number, any[]>()
    filtered.forEach((r) => { const f = r.floor ?? 0; if (!m.has(f)) m.set(f, []); m.get(f)!.push(r) })
    return [...m.entries()].sort((a, b) => a[0] - b[0])
  }, [filtered])

  const active = rooms.filter((r) => r.is_active)
  const occPct = active.length ? Math.round(((counts.occupied || 0) / active.length) * 100) : 0

  async function setStatus(room: any, status: RStatus) {
    if (status === room.status) return
    setBusyId(room.id)
    const { error } = await db.from("rooms").update({ status }).eq("id", room.id).eq("hotel_id", profile!.hotel_id)
    setBusyId(null)
    if (error) return toast.error("Could not update status: " + error.message)
    setRooms((rs) => rs.map((r) => (r.id === room.id ? { ...r, status } : r)))
    toast.success(`Room ${room.room_number} set to ${META[status].label.toLowerCase()}`)
  }

  function openModal(room?: any) {
    setForm(room ? {
      room_number: room.room_number, floor: String(room.floor ?? 1), room_type_id: room.room_type_id || "",
      notes: room.notes || "", is_active: room.is_active,
    } : emptyForm)
    setModal({ id: room?.id ?? null })
  }

  async function save() {
    if (!profile?.hotel_id || !modal) return
    if (!form.room_number.trim()) return toast.error("Enter a room number")
    if (!form.room_type_id) return toast.error("Select a room type")
    const payload = {
      room_number: form.room_number.trim(), floor: Number(form.floor) || 0, room_type_id: form.room_type_id,
      notes: form.notes.trim() || null, is_active: form.is_active,
    }
    setSaving(true)
    const { error } = modal.id
      ? await db.from("rooms").update(payload).eq("id", modal.id).eq("hotel_id", profile.hotel_id)
      : await db.from("rooms").insert({ ...payload, hotel_id: profile.hotel_id, status: "available" })
    setSaving(false)
    if (error) return toast.error(error.code === "23505" ? "A room with this number already exists. Use a different number." : "Could not save room: " + error.message)
    toast.success(modal.id ? "Room updated" : "Room added")
    setModal(null)
    load()
  }

  const canEdit = can(ACTIONS.EDIT_ROOMS)
  const canStatus = can(ACTIONS.UPDATE_ROOM_STATUS)

  function StatusSelect({ room }: { room: any }) {
    if (!canStatus) return null
    return (
      <select className="form-select" style={{ padding: "5px 28px 5px 10px", fontSize: 12, minHeight: mobile ? 44 : undefined }} value={room.status}
        disabled={busyId === room.id} onChange={(e) => setStatus(room, e.target.value as RStatus)} aria-label={`Status for room ${room.room_number}`}>
        {STATUSES.map((s) => <option key={s} value={s}>{META[s].label}</option>)}
      </select>
    )
  }

  function Occupant({ room }: { room: any }) {
    const o = occupancy[room.id]
    if (!o) return null
    return (
      <>
        {o.current && (
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {o.current.guest ? <Link href={`/guests/${o.current.guest.id}`} style={{ color: "var(--text-primary)", fontWeight: 500 }}>{o.current.guest.full_name}</Link> : "Guest"}
            <span style={{ color: "var(--text-muted)" }}> until {fmt(o.current.check_out_date)}</span>
          </div>
        )}
        {o.next && (
          <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>Next: {o.next.guest?.full_name || "Guest"} on {fmt(o.next.check_in_date)}</div>
        )}
      </>
    )
  }

  return (
    <PageShell
      title="Rooms"
      subtitle={`${rooms.length} rooms across ${new Set(rooms.map((r) => r.floor)).size} floors`}
      actions={canEdit ? <button className="btn btn-primary" onClick={() => openModal()}>{I.plus} Add room</button> : null}
    >
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "repeat(2,1fr)" : "repeat(4,1fr)", gap: 12, marginBottom: 16 }}>
        <StatCard label="Occupancy" value={`${occPct}%`} icon={I.bed} accent="var(--accent)" sub={`${counts.occupied || 0} of ${active.length} active rooms`} />
        <StatCard label="Available" value={counts.available || 0} accent="var(--green)" />
        <StatCard label="Cleaning" value={counts.cleaning || 0} accent="var(--amber)" />
        <StatCard label="Out of service" value={(counts.maintenance || 0) + (counts.blocked || 0)} accent="var(--red)" sub="Maintenance + blocked" />
      </div>

      <FilterBar>
        <div className="filter-tabs" style={{ maxWidth: "100%" }}>
          <button className={"filter-tab" + (filter === "all" ? " active" : "")} onClick={() => setFilter("all")}>All<span className="tab-count">{counts.all || 0}</span></button>
          {STATUSES.map((s) => (
            <button key={s} className={"filter-tab" + (filter === s ? " active" : "")} onClick={() => setFilter(s)}>
              {META[s].label}<span className="tab-count">{counts[s] || 0}</span>
            </button>
          ))}
        </div>
        <div className="search-wrap">
          {I.search}
          <input className="search-input" placeholder="Search room, type or guest" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search rooms" />
        </div>
        <div className="filter-tabs" style={{ marginLeft: "auto" }}>
          <button className={"filter-tab" + (view === "grid" ? " active" : "")} onClick={() => setView("grid")} aria-label="Grid view">{I.grid} Grid</button>
          <button className={"filter-tab" + (view === "list" ? " active" : "")} onClick={() => setView("list")} aria-label="List view">{I.list} List</button>
        </div>
      </FilterBar>

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 12 }}>
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 130 }} />)}
        </div>
      ) : loadError ? (
        <EmptyState title="Could not load rooms" description={loadError} action={<button className="btn btn-secondary" onClick={load}>Retry</button>} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={I.bed} title={rooms.length ? "No rooms match your filters" : "No rooms yet"}
          description={rooms.length ? "Try a different status or search term." : "Add a room to start taking bookings."}
          action={!rooms.length && canEdit ? <button className="btn btn-primary" onClick={() => openModal()}>Add room</button> : undefined} />
      ) : (
        byFloor.map(([floor, list]) => (
          <section key={floor} style={{ marginBottom: 22 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <h2 className="section-label">{floor === 0 ? "Ground floor" : `Floor ${floor}`}</h2>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{list.length} room{list.length === 1 ? "" : "s"}</span>
              <div className="divider" style={{ flex: 1 }} />
            </div>
            {view === "grid" ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(220px,1fr))", gap: 12 }}>
                {list.map((r) => {
                  const m = META[r.status as RStatus] || META.available
                  return (
                    <div key={r.id} className="panel" style={{ padding: 14, borderTop: `2px solid ${m.color}`, opacity: r.is_active ? 1 : 0.55, display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                        <div>
                          <div className="mono" style={{ fontSize: 20, fontWeight: 600 }}>{r.room_number}</div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{r.room_type?.name || "No type"}</div>
                        </div>
                        <StatusPill tone={m.tone}>{m.label}</StatusPill>
                      </div>
                      <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        {inr.format(Number(r.price_override ?? r.room_type?.base_price ?? 0))}/night
                      </div>
                      <div style={{ minHeight: 18 }}><Occupant room={r} /></div>
                      {!r.is_active && <span style={{ fontSize: 11, color: "var(--amber)" }}>Inactive</span>}
                      {r.notes && <div style={{ fontSize: 11.5, color: "var(--text-muted)" }} className="truncate">{r.notes}</div>}
                      <div style={{ display: "flex", gap: 6, marginTop: "auto" }}>
                        <div style={{ flex: 1 }}><StatusSelect room={r} /></div>
                        {canEdit && <button className="btn btn-secondary btn-icon" style={mobile ? { width: 44, height: 44 } : undefined} onClick={() => openModal(r)} aria-label={`Edit room ${r.room_number}`}>{I.edit}</button>}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : mobile ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {list.map((r) => {
                  const m = META[r.status as RStatus] || META.available
                  return (
                    <div key={r.id} className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span className="mono" style={{ fontWeight: 600 }}>{r.room_number} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{r.room_type?.name}</span></span>
                        <StatusPill tone={m.tone}>{m.label}</StatusPill>
                      </div>
                      <Occupant room={r} />
                      <div style={{ display: "flex", gap: 6 }}>
                        <div style={{ flex: 1 }}><StatusSelect room={r} /></div>
                        {canEdit && <button className="btn btn-secondary btn-icon" style={{ width: 44, height: 44 }} onClick={() => openModal(r)} aria-label={`Edit room ${r.room_number}`}>{I.edit}</button>}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="panel">
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead><tr><th>Room</th><th>Type</th><th>Rate</th><th>Status</th><th>Guest / next arrival</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                    <tbody>
                      {list.map((r) => {
                        const m = META[r.status as RStatus] || META.available
                        return (
                          <tr key={r.id} style={{ opacity: r.is_active ? 1 : 0.55 }}>
                            <td className="mono" style={{ fontWeight: 600 }}>{r.room_number}</td>
                            <td>{r.room_type?.name || "-"}</td>
                            <td className="mono">{inr.format(Number(r.price_override ?? r.room_type?.base_price ?? 0))}</td>
                            <td><StatusPill tone={m.tone}>{m.label}</StatusPill></td>
                            <td><Occupant room={r} /></td>
                            <td>
                              <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", alignItems: "center" }}>
                                <StatusSelect room={r} />
                                {canEdit && <button className="btn btn-secondary btn-icon" onClick={() => openModal(r)} aria-label={`Edit room ${r.room_number}`}>{I.edit}</button>}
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
          </section>
        ))
      )}

      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.id ? "Edit room" : "Add room"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving..." : modal?.id ? "Save changes" : "Add room"}</button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="rm-no">Room number</label>
            <input id="rm-no" className="form-input" value={form.room_number} onChange={(e) => setForm({ ...form, room_number: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="rm-fl">Floor</label>
            <input id="rm-fl" type="number" className="form-input" value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="rm-ty">Room type</label>
            <select id="rm-ty" className="form-select" value={form.room_type_id} onChange={(e) => setForm({ ...form, room_type_id: e.target.value })}>
              <option value="">Select type</option>
              {types.map((t) => <option key={t.id} value={t.id}>{t.name} - {inr.format(Number(t.base_price))}</option>)}
            </select>
            {types.length === 0 && <span style={{ fontSize: 12, color: "var(--amber)" }}>No room types defined yet.</span>}
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="rm-nt">Notes</label>
            <textarea id="rm-nt" className="form-textarea" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <label style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer", minHeight: 32 }}>
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Room is active (can be booked)
          </label>
        </div>
      </Modal>
    </PageShell>
  )
}
