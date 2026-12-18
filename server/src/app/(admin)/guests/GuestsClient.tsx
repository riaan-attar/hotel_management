"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { PageShell, StatCard, StatusPill, Modal, EmptyState, FilterBar } from "@/components/admin"

const db = createClient() as any

const ID_TYPES: { value: string; label: string }[] = [
  { value: "aadhaar", label: "Aadhaar" },
  { value: "passport", label: "Passport" },
  { value: "driving_license", label: "Driving licence" },
  { value: "voter_id", label: "Voter ID" },
  { value: "pan_card", label: "PAN card" },
]
const idLabel = (v: string | null) => ID_TYPES.find((t) => t.value === v)?.label || "-"

const I = {
  search: <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>,
  plus: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 5v14M5 12h14" /></svg>,
  users: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg>,
  star: (filled: boolean) => <svg width="15" height="15" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z" /></svg>,
  edit: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>,
}

interface GForm {
  full_name: string; phone: string; email: string; nationality: string; id_proof_type: string; id_proof_number: string
  address: string; city: string; state: string; date_of_birth: string; notes: string
}
const emptyForm: GForm = { full_name: "", phone: "", email: "", nationality: "Indian", id_proof_type: "", id_proof_number: "", address: "", city: "", state: "", date_of_birth: "", notes: "" }

export default function GuestsClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const [guests, setGuests] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [tab, setTab] = useState<"all" | "vip" | "repeat">("all")
  const [mobile, setMobile] = useState(false)
  const [modal, setModal] = useState<{ id: string | null } | null>(null)
  const [form, setForm] = useState<GForm>(emptyForm)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const on = () => setMobile(window.innerWidth < 768)
    on()
    window.addEventListener("resize", on)
    return () => window.removeEventListener("resize", on)
  }, [])

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    const { data, error } = await db.from("guests").select("*").eq("hotel_id", profile.hotel_id).order("created_at", { ascending: false }).limit(1000)
    if (error) { setLoadError(error.message); toast.error("Could not load guests: " + error.message) }
    else { setLoadError(null); setGuests(data || []) }
    setLoading(false)
  }, [profile?.hotel_id])

  useEffect(() => { load() }, [load])

  const vipCount = guests.filter((g) => g.is_vip).length
  const repeatCount = guests.filter((g) => (g.total_stays || 0) > 1).length

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return guests.filter((g) => {
      if (tab === "vip" && !g.is_vip) return false
      if (tab === "repeat" && !((g.total_stays || 0) > 1)) return false
      if (!s) return true
      return (g.full_name || "").toLowerCase().includes(s) || (g.phone || "").toLowerCase().includes(s) ||
        (g.email || "").toLowerCase().includes(s) || (g.city || "").toLowerCase().includes(s) || (g.id_proof_number || "").toLowerCase().includes(s)
    })
  }, [guests, q, tab])

  const newThisMonth = useMemo(() => {
    const d = new Date()
    return guests.filter((g) => { const c = new Date(g.created_at); return c.getMonth() === d.getMonth() && c.getFullYear() === d.getFullYear() }).length
  }, [guests])

  function openModal(g?: any) {
    setForm(g ? {
      full_name: g.full_name || "", phone: g.phone || "", email: g.email || "", nationality: g.nationality || "",
      id_proof_type: g.id_proof_type || "", id_proof_number: g.id_proof_number || "", address: g.address || "",
      city: g.city || "", state: g.state || "", date_of_birth: g.date_of_birth || "", notes: g.notes || "",
    } : emptyForm)
    setModal({ id: g?.id ?? null })
  }

  async function save() {
    if (!profile?.hotel_id || !modal) return
    if (!form.full_name.trim()) return toast.error("Enter the guest's full name")
    if (form.id_proof_number.trim() && !form.id_proof_type) return toast.error("Select an ID proof type")
    const n = (v: string) => v.trim() || null
    const payload = {
      full_name: form.full_name.trim(), phone: n(form.phone), email: n(form.email), nationality: n(form.nationality),
      id_proof_type: form.id_proof_type || null, id_proof_number: n(form.id_proof_number), address: n(form.address),
      city: n(form.city), state: n(form.state), date_of_birth: form.date_of_birth || null, notes: n(form.notes),
    }
    setSaving(true)
    const { error } = modal.id
      ? await db.from("guests").update(payload).eq("id", modal.id).eq("hotel_id", profile.hotel_id)
      : await db.from("guests").insert({ ...payload, hotel_id: profile.hotel_id })
    setSaving(false)
    if (error) return toast.error("Could not save guest: " + error.message)
    toast.success(modal.id ? "Guest updated" : "Guest added")
    setModal(null)
    load()
  }

  async function toggleVip(g: any) {
    const next = !g.is_vip
    const { error } = await db.from("guests").update({ is_vip: next }).eq("id", g.id).eq("hotel_id", profile!.hotel_id)
    if (error) return toast.error("Could not update VIP status: " + error.message + ". The latest database migration may not be applied.")
    setGuests((gs) => gs.map((x) => (x.id === g.id ? { ...x, is_vip: next } : x)))
    toast.success(next ? `${g.full_name} marked VIP` : `${g.full_name} is no longer VIP`)
  }

  const canEdit = can(ACTIONS.EDIT_GUESTS)
  const initials = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((x) => x[0]).join("")

  const Actions = ({ g }: { g: any }) => (
    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
      {canEdit && (
        <button className="btn btn-ghost btn-icon" style={{ color: g.is_vip ? "var(--amber)" : undefined, ...(mobile ? { width: 44, height: 44 } : {}) }}
          onClick={() => toggleVip(g)} aria-pressed={!!g.is_vip} aria-label={g.is_vip ? `Remove VIP from ${g.full_name}` : `Mark ${g.full_name} as VIP`}>{I.star(!!g.is_vip)}</button>
      )}
      {canEdit && <button className="btn btn-secondary btn-icon" style={mobile ? { width: 44, height: 44 } : undefined} onClick={() => openModal(g)} aria-label={`Edit ${g.full_name}`}>{I.edit}</button>}
      <Link href={`/guests/${g.id}`} className="btn btn-secondary btn-sm" style={mobile ? { minHeight: 44 } : undefined}>View</Link>
    </div>
  )

  return (
    <PageShell
      title="Guests"
      subtitle={`${guests.length} guest profiles with contact details and ID proof`}
      actions={canEdit ? <button className="btn btn-primary" onClick={() => openModal()}>{I.plus} Add guest</button> : null}
    >
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "repeat(2,1fr)" : "repeat(4,1fr)", gap: 12, marginBottom: 16 }}>
        <StatCard label="Total guests" value={guests.length} icon={I.users} accent="var(--accent)" />
        <StatCard label="New this month" value={newThisMonth} accent="var(--blue)" />
        <StatCard label="Repeat guests" value={repeatCount} accent="var(--green)" sub="More than one stay" />
        <StatCard label="VIP" value={vipCount} accent="var(--amber)" />
      </div>

      <FilterBar>
        <div className="filter-tabs">
          <button className={"filter-tab" + (tab === "all" ? " active" : "")} onClick={() => setTab("all")}>All<span className="tab-count">{guests.length}</span></button>
          <button className={"filter-tab" + (tab === "vip" ? " active" : "")} onClick={() => setTab("vip")}>VIP<span className="tab-count">{vipCount}</span></button>
          <button className={"filter-tab" + (tab === "repeat" ? " active" : "")} onClick={() => setTab("repeat")}>Repeat<span className="tab-count">{repeatCount}</span></button>
        </div>
        <div className="search-wrap">
          {I.search}
          <input className="search-input" placeholder="Search name, phone, email, city or ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search guests" />
        </div>
      </FilterBar>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {Array.from({ length: 7 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56 }} />)}
        </div>
      ) : loadError ? (
        <EmptyState title="Could not load guests" description={loadError} action={<button className="btn btn-secondary" onClick={load}>Retry</button>} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={I.users} title={guests.length ? "No guests match your search" : "No guests yet"}
          description={guests.length ? "Try a different name, phone number or filter." : "Add a guest here, or create a booking to add one."}
          action={!guests.length && canEdit ? <button className="btn btn-primary" onClick={() => openModal()}>Add guest</button> : undefined} />
      ) : mobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filtered.map((g) => (
            <div key={g.id} className="panel" style={{ padding: 14 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <span className="avatar avatar-lg" style={{ background: "var(--accent-glow)", color: "var(--accent-light)" }}>{initials(g.full_name)}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    <span className="truncate">{g.full_name}</span>{g.is_vip && <StatusPill tone="amber">VIP</StatusPill>}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{g.phone || g.email || "No contact"}</div>
                </div>
                <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>{g.total_stays || 0} stays</div>
              </div>
              <div style={{ marginTop: 10 }}><Actions g={g} /></div>
            </div>
          ))}
        </div>
      ) : (
        <div className="panel">
          <div className="table-wrapper">
            <table className="data-table">
              <thead><tr><th>Guest</th><th>Contact</th><th>Location</th><th>ID proof</th><th style={{ textAlign: "right" }}>Stays</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>
                {filtered.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <span className="avatar avatar-md" style={{ background: "var(--accent-glow)", color: "var(--accent-light)" }}>{initials(g.full_name)}</span>
                        <div>
                          <Link href={`/guests/${g.id}`} style={{ color: "var(--text-primary)", fontWeight: 500 }}>{g.full_name}</Link>
                          <div style={{ display: "flex", gap: 6, marginTop: 2 }}>
                            {g.is_vip && <StatusPill tone="amber">VIP</StatusPill>}
                            {(g.total_stays || 0) > 1 && <StatusPill tone="green">Repeat</StatusPill>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{g.phone || "-"}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{g.email || ""}</div>
                    </td>
                    <td style={{ color: "var(--text-secondary)" }}>{[g.city, g.state].filter(Boolean).join(", ") || g.nationality || "-"}</td>
                    <td>
                      <div>{idLabel(g.id_proof_type)}</div>
                      {g.id_proof_number && <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{g.id_proof_number}</div>}
                    </td>
                    <td className="mono" style={{ textAlign: "right" }}>{g.total_stays || 0}</td>
                    <td><Actions g={g} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.id ? "Edit guest" : "Add guest"}
        size="lg"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={saving} onClick={save}>{saving ? "Saving..." : modal?.id ? "Save changes" : "Add guest"}</button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 14 }}>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="g-name">Full name *</label>
            <input id="g-name" className="form-input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-ph">Phone</label>
            <input id="g-ph" className="form-input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-em">Email</label>
            <input id="g-em" type="email" className="form-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-idt">ID proof type</label>
            <select id="g-idt" className="form-select" value={form.id_proof_type} onChange={(e) => setForm({ ...form, id_proof_type: e.target.value })}>
              <option value="">None</option>
              {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-idn">ID proof number</label>
            <input id="g-idn" className="form-input" value={form.id_proof_number} onChange={(e) => setForm({ ...form, id_proof_number: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-nat">Nationality</label>
            <input id="g-nat" className="form-input" value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-dob">Date of birth</label>
            <input id="g-dob" type="date" className="form-input" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-city">City</label>
            <input id="g-city" className="form-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="g-st">State</label>
            <input id="g-st" className="form-input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="g-ad">Address</label>
            <input id="g-ad" className="form-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="g-nt">Notes</label>
            <textarea id="g-nt" className="form-textarea" placeholder="Preferences, allergies, special handling" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
      </Modal>
    </PageShell>
  )
}
