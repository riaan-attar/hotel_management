"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { PageShell, Panel, StatCard, StatusPill, Modal, EmptyState } from "@/components/admin"
import { inr } from "@/lib/reports/metrics"

interface RoomType {
  id: string; name: string; description: string | null; base_price: number
  max_occupancy: number; amenities: string[] | null; is_active: boolean
}
interface RoomLite { id: string; room_number: string; room_type_id: string | null; status: string; is_active: boolean; price_override: number | null }

interface FormState { id?: string; name: string; description: string; base_price: string; max_occupancy: string; amenities: string[]; is_active: boolean }
const EMPTY: FormState = { name: "", description: "", base_price: "", max_occupancy: "2", amenities: [], is_active: true }

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

export default function RoomTypesClient() {
  const db = createClient() as any
  const { profile, isLoading: authLoading } = useAuth()
  const { can } = usePermissions()
  const canEdit = can(ACTIONS.EDIT_ROOMS)

  const [types, setTypes] = useState<RoomType[]>([])
  const [rooms, setRooms] = useState<RoomLite[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<FormState | null>(null)
  const [tagInput, setTagInput] = useState("")
  const [saving, setSaving] = useState(false)
  const [confirmDel, setConfirmDel] = useState<RoomType | null>(null)

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    setLoading(true)
    const [t, r] = await Promise.all([
      db.from("room_types").select("id,name,description,base_price,max_occupancy,amenities,is_active").eq("hotel_id", profile.hotel_id).order("base_price"),
      db.from("rooms").select("id,room_number,room_type_id,status,is_active,price_override").eq("hotel_id", profile.hotel_id),
    ])
    if (t.error) { setError(t.error.message); toast.error("Could not load room types: " + t.error.message) }
    else setError(null)
    if (r.error) toast.error("Could not load rooms: " + r.error.message)
    setTypes(t.data ?? [])
    setRooms(r.data ?? [])
    setLoading(false)
  }, [profile?.hotel_id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!authLoading) load() }, [authLoading, load])

  const byType = useMemo(() => {
    const m: Record<string, RoomLite[]> = {}
    rooms.forEach((r) => { if (r.room_type_id) (m[r.room_type_id] ||= []).push(r) })
    return m
  }, [rooms])

  const totalRooms = rooms.length
  const avgRate = types.length ? types.reduce((s, t) => s + Number(t.base_price), 0) / types.length : 0

  function openNew() { setForm({ ...EMPTY }); setTagInput("") }
  function openEdit(t: RoomType) {
    setForm({ id: t.id, name: t.name, description: t.description ?? "", base_price: String(t.base_price), max_occupancy: String(t.max_occupancy), amenities: t.amenities ?? [], is_active: t.is_active })
    setTagInput("")
  }

  function commitTags(raw: string) {
    if (!form) return
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    const set = new Set(form.amenities.map((a) => a.toLowerCase()))
    const add = parts.filter((p) => !set.has(p.toLowerCase()))
    setForm({ ...form, amenities: [...form.amenities, ...add] })
  }

  async function save() {
    if (!form || !profile?.hotel_id) return
    const name = form.name.trim()
    const price = Number(form.base_price)
    const occ = parseInt(form.max_occupancy, 10)
    if (!name) return toast.error("Enter a room type name")
    if (!Number.isFinite(price) || price < 0) return toast.error("Enter a base price greater than zero")
    if (!Number.isFinite(occ) || occ < 1) return toast.error("Max occupancy must be at least 1")
    if (types.some((t) => t.id !== form.id && t.name.trim().toLowerCase() === name.toLowerCase())) return toast.error("A room type with this name already exists. Use a different name.")
    const amenities = [...form.amenities]
    if (tagInput.trim()) tagInput.split(",").map((s) => s.trim()).filter(Boolean).forEach((a) => { if (!amenities.some((x) => x.toLowerCase() === a.toLowerCase())) amenities.push(a) })
    const payload = { name, description: form.description.trim() || null, base_price: price, max_occupancy: occ, amenities, is_active: form.is_active }
    setSaving(true)
    const res = form.id
      ? await db.from("room_types").update(payload).eq("id", form.id).eq("hotel_id", profile.hotel_id)
      : await db.from("room_types").insert({ ...payload, hotel_id: profile.hotel_id })
    setSaving(false)
    if (res.error) return toast.error(res.error.code === "23505" ? "A room type with this name already exists" : res.error.message)
    toast.success(form.id ? "Room type updated" : "Room type created")
    setForm(null)
    load()
  }

  async function toggleActive(t: RoomType) {
    if (!profile?.hotel_id) return
    const { error } = await db.from("room_types").update({ is_active: !t.is_active }).eq("id", t.id).eq("hotel_id", profile.hotel_id)
    if (error) return toast.error(error.message)
    toast.success(t.is_active ? "Room type deactivated" : "Room type activated")
    load()
  }

  async function remove(t: RoomType) {
    if (!profile?.hotel_id) return
    const { error } = await db.from("room_types").delete().eq("id", t.id).eq("hotel_id", profile.hotel_id)
    if (error) toast.error(error.message)
    else toast.success("Room type deleted")
    setConfirmDel(null)
    load()
  }

  if (!authLoading && profile && !can(ACTIONS.VIEW_ROOMS)) {
    return <PageShell title="Room types & rates"><EmptyState title="Access denied" description="Your role cannot view room types. Ask an admin for access." /></PageShell>
  }

  return (
    <PageShell
      title="Room types & rates"
      subtitle={canEdit ? "Room categories with base rates, occupancy and amenities" : "Room categories with base rates. You can view but not edit them."}
      actions={canEdit ? <button className="btn btn-primary" onClick={openNew}>+ Add room type</button> : undefined}
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, marginBottom: 20 }}>
        <StatCard label="Room types" value={types.length} sub={`${types.filter((t) => t.is_active).length} active`} accent="var(--accent)" icon={<Icon d="M3 9l9-6 9 6v11a1 1 0 01-1 1H4a1 1 0 01-1-1z" />} />
        <StatCard label="Total rooms" value={totalRooms} sub={`${rooms.filter((r) => r.status === "occupied").length} occupied now`} accent="var(--blue)" icon={<Icon d="M3 20V8m18 12v-6a3 3 0 00-3-3H3m0 5h18" />} />
        <StatCard label="Avg base rate" value={inr.format(avgRate)} sub="per night, across types" accent="var(--green)" icon={<Icon d="M6 4h12M6 9h12M9 4c4 0 6 2 6 5s-2 5-6 5l6 6" />} />
      </div>

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(300px,1fr))", gap: 14 }}>
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 240 }} />)}
        </div>
      ) : error ? (
        <EmptyState title="Could not load room types" description={error} action={<button className="btn btn-secondary" onClick={load}>Retry</button>} />
      ) : types.length === 0 ? (
        <EmptyState title="No room types yet" description="Add a room type to set base rates for rooms." action={canEdit ? <button className="btn btn-primary" onClick={openNew}>+ Add room type</button> : undefined} />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,320px),1fr))", gap: 14 }}>
          {types.map((t) => {
            const rs = byType[t.id] ?? []
            const occupied = rs.filter((r) => r.status === "occupied").length
            const overrides = rs.filter((r) => r.price_override != null && Number(r.price_override) !== Number(t.base_price))
            return (
              <Panel key={t.id} padded style={{ opacity: t.is_active ? 1 : 0.65 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 16, fontWeight: 700, overflowWrap: "anywhere" }}>{t.name}</div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>Sleeps up to {t.max_occupancy}</div>
                  </div>
                  <StatusPill tone={t.is_active ? "green" : "gray"}>{t.is_active ? "Active" : "Inactive"}</StatusPill>
                </div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 700, margin: "12px 0 6px" }}>
                  {inr.format(Number(t.base_price))}<span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 500 }}> / night</span>
                </div>
                {t.description && <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "0 0 10px", lineHeight: 1.5 }}>{t.description}</p>}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                  {(t.amenities ?? []).length === 0 && <span style={{ fontSize: 12, color: "var(--text-muted)" }}>No amenities listed</span>}
                  {(t.amenities ?? []).map((a) => <span key={a} className="pill pill-gray">{a}</span>)}
                </div>
                <div style={{ display: "flex", gap: 16, fontSize: 12, color: "var(--text-secondary)", paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                  <span><strong style={{ color: "var(--text-primary)" }}>{rs.length}</strong> rooms</span>
                  <span><strong style={{ color: "var(--text-primary)" }}>{occupied}</strong> occupied</span>
                </div>
                {overrides.length > 0 && (
                  <div style={{ marginTop: 10, fontSize: 12 }}>
                    <div style={{ color: "var(--text-muted)", marginBottom: 4 }}>Effective rate overrides</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {overrides.map((r) => <span key={r.id} className="pill pill-amber mono">#{r.room_number}: {inr.format(Number(r.price_override))}</span>)}
                    </div>
                  </div>
                )}
                {canEdit && (
                  <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                    <button className="btn btn-secondary btn-sm" style={{ minHeight: 36 }} onClick={() => openEdit(t)}>Edit</button>
                    <button className="btn btn-ghost btn-sm" style={{ minHeight: 36 }} onClick={() => toggleActive(t)}>{t.is_active ? "Deactivate" : "Activate"}</button>
                    {rs.length === 0 && <button className="btn btn-danger btn-sm" style={{ minHeight: 36 }} onClick={() => setConfirmDel(t)}>Delete</button>}
                  </div>
                )}
                {canEdit && rs.length > 0 && <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 8 }}>In use by rooms: deactivate instead of deleting.</div>}
              </Panel>
            )
          })}
        </div>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit room type" : "Add room type"}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setForm(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
        </>}
      >
        {form && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="rt-name">Name</label>
              <input id="rt-name" className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Deluxe Double" />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="rt-desc">Description</label>
              <textarea id="rt-desc" className="form-textarea" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="rt-price">Base price (INR/night)</label>
                <input id="rt-price" className="form-input" type="number" min={0} inputMode="decimal" value={form.base_price} onChange={(e) => setForm({ ...form, base_price: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="rt-occ">Max occupancy</label>
                <input id="rt-occ" className="form-input" type="number" min={1} value={form.max_occupancy} onChange={(e) => setForm({ ...form, max_occupancy: e.target.value })} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="rt-am">Amenities (press Enter or comma to add)</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: form.amenities.length ? 8 : 0 }}>
                {form.amenities.map((a) => (
                  <span key={a} className="pill pill-purple" style={{ gap: 6 }}>
                    {a}
                    <button type="button" aria-label={`Remove ${a}`} onClick={() => setForm({ ...form, amenities: form.amenities.filter((x) => x !== a) })} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, fontSize: 14, lineHeight: 1 }}>&#215;</button>
                  </span>
                ))}
              </div>
              <input
                id="rt-am" className="form-input" value={tagInput} placeholder="WiFi, AC, Balcony"
                onChange={(e) => {
                  const v = e.target.value
                  if (v.includes(",")) { commitTags(v); setTagInput("") } else setTagInput(v)
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); commitTags(tagInput); setTagInput("") }
                  else if (e.key === "Backspace" && !tagInput && form.amenities.length) setForm({ ...form, amenities: form.amenities.slice(0, -1) })
                }}
                onBlur={() => { if (tagInput.trim()) { commitTags(tagInput); setTagInput("") } }}
              />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, minHeight: 44, cursor: "pointer" }}>
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} style={{ width: 18, height: 18, accentColor: "var(--accent)" }} />
              Active (available for new rooms and bookings)
            </label>
          </div>
        )}
      </Modal>

      <Modal
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        title="Delete room type"
        footer={<>
          <button className="btn btn-secondary" onClick={() => setConfirmDel(null)}>Cancel</button>
          <button className="btn btn-danger" onClick={() => confirmDel && remove(confirmDel)}>Delete</button>
        </>}
      >
        <p style={{ fontSize: 14, color: "var(--text-secondary)", margin: 0 }}>Delete &quot;{confirmDel?.name}&quot;? No rooms use it. This cannot be undone.</p>
      </Modal>
    </PageShell>
  )
}
