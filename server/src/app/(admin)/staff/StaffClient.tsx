"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { EmptyState, FilterBar, Modal, PageShell, StatCard, StatusPill, Panel } from "@/components/admin"

const db = createClient() as any

const fmtINR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
const fmtDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

const ROLES = ["admin", "manager", "receptionist", "housekeeping", "security", "kitchen"] as const
const ROLE_LABEL: Record<string, string> = {
  admin: "Admin", manager: "Manager", receptionist: "Receptionist", housekeeping: "Housekeeping", security: "Security", kitchen: "Kitchen",
}
const ROLE_TONE: Record<string, "purple" | "blue" | "green" | "amber" | "red" | "gray"> = {
  admin: "purple", manager: "blue", receptionist: "green", housekeeping: "amber", security: "red", kitchen: "gray",
}
const ATT_META: Record<string, { label: string; tone: "green" | "red" | "amber" | "blue" | "gray" }> = {
  present: { label: "Present", tone: "green" },
  absent: { label: "Absent", tone: "red" },
  half_day: { label: "Half day", tone: "amber" },
  leave: { label: "On leave", tone: "blue" },
  holiday: { label: "Holiday", tone: "gray" },
}

interface StaffRow {
  id: string
  employee_code: string
  full_name: string
  role: string
  department: string | null
  phone: string
  email: string | null
  address: string | null
  date_of_joining: string
  date_of_birth: string | null
  salary: number | null
  emergency_contact: string | null
  is_active: boolean
  notes: string | null
}
interface FormState {
  full_name: string
  employee_code: string
  role: string
  department: string
  phone: string
  email: string
  date_of_joining: string
  date_of_birth: string
  salary: string
  emergency_contact: string
  address: string
  notes: string
}

const IcoPlus = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
)
const IcoSearch = () => (
  <svg className="search-icon" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" /><path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
)
const IcoUsers = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><circle cx="7" cy="6" r="3" stroke="currentColor" strokeWidth="1.5" /><path d="M1.5 15c.5-3 2.8-4.5 5.5-4.5s5 1.5 5.5 4.5M12 3.2a3 3 0 010 5.6M14.5 10.8c1.2.7 2 2 2.2 4.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
)
const IcoEdit = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M9.5 2l2.5 2.5L5 11.5 2 12l.5-3L9.5 2z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
)
const IcoPower = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M7 1.5v5M3.8 3.6a5 5 0 106.4 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
)

function initials(name: string) {
  return name.split(" ").filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase()
}
const AV = ["#6c5ce7", "#00b894", "#0984e3", "#e17055", "#e84393", "#a29bfe"]
function avColor(name: string) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  return AV[Math.abs(h) % AV.length]
}
function Av({ name }: { name: string }) {
  const c = avColor(name)
  return <div className="avatar avatar-lg" style={{ background: c + "26", color: c, border: "1px solid " + c + "55" }}>{initials(name)}</div>
}

function nextCode(codes: string[]) {
  let max = 0
  codes.forEach((c) => { const m = /(\d+)\s*$/.exec(c || ""); if (m) max = Math.max(max, parseInt(m[1], 10)) })
  return "EMP-" + String(max + 1).padStart(3, "0")
}

export default function StaffClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const canEdit = can(ACTIONS.EDIT_STAFF)
  const canSalary = can(ACTIONS.VIEW_SALARY)

  const todayStr = useMemo(() => ymd(new Date()), [])
  const [isMobile, setIsMobile] = useState(false)
  const [loading, setLoading] = useState(true)
  const [staff, setStaff] = useState<StaffRow[]>([])
  const [attMap, setAttMap] = useState<Record<string, string>>({})

  const [roleFilter, setRoleFilter] = useState("all")
  const [deptFilter, setDeptFilter] = useState("all")
  const [activeFilter, setActiveFilter] = useState<"all" | "active" | "inactive">("active")
  const [search, setSearch] = useState("")

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<StaffRow | null>(null)
  const [form, setForm] = useState<FormState>(blank(""))
  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState<StaffRow | null>(null)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    setLoading(true)
    try {
      const cols = "id, employee_code, full_name, role, department, phone, email, address, date_of_joining, date_of_birth, emergency_contact, is_active, notes" + (canSalary ? ", salary" : "")
      const [s, a] = await Promise.all([
        db.from("staff").select(cols).eq("hotel_id", profile.hotel_id).order("full_name"),
        db.from("attendance").select("staff_id, status").eq("hotel_id", profile.hotel_id).eq("date", todayStr),
      ])
      if (s.error) toast.error("Could not load staff: " + s.error.message)
      if (a.error) toast.error("Could not load today's attendance: " + a.error.message)
      setStaff(((s.data as any[]) || []).map((r) => ({ ...r, salary: r.salary == null ? null : Number(r.salary) })))
      const m: Record<string, string> = {}
      ;((a.data as any[]) || []).forEach((r) => { m[r.staff_id] = r.status })
      setAttMap(m)
    } catch (e: any) {
      toast.error("Could not load staff: " + (e?.message || "no details returned") + ". Refresh to try again.")
    } finally {
      setLoading(false)
    }
  }, [profile?.hotel_id, todayStr, canSalary])

  useEffect(() => { load() }, [load])

  function blank(code: string): FormState {
    return {
      full_name: "", employee_code: code, role: "receptionist", department: "", phone: "", email: "",
      date_of_joining: todayStr, date_of_birth: "", salary: "", emergency_contact: "", address: "", notes: "",
    }
  }

  const departments = useMemo(
    () => Array.from(new Set(staff.map((s) => s.department).filter(Boolean) as string[])).sort(),
    [staff]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return staff.filter((s) => {
      if (roleFilter !== "all" && s.role !== roleFilter) return false
      if (deptFilter !== "all" && s.department !== deptFilter) return false
      if (activeFilter === "active" && !s.is_active) return false
      if (activeFilter === "inactive" && s.is_active) return false
      if (!q) return true
      return (
        s.full_name.toLowerCase().includes(q) || s.employee_code.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) || (s.email || "").toLowerCase().includes(q)
      )
    })
  }, [staff, roleFilter, deptFilter, activeFilter, search])

  const counts = useMemo(() => {
    const active = staff.filter((s) => s.is_active)
    return {
      total: staff.length,
      active: active.length,
      inactive: staff.length - active.length,
      present: active.filter((s) => attMap[s.id] === "present" || attMap[s.id] === "half_day").length,
      payroll: active.reduce((a, s) => a + (s.salary || 0), 0),
    }
  }, [staff, attMap])

  const openAdd = () => {
    setEditing(null)
    setForm(blank(nextCode(staff.map((s) => s.employee_code))))
    setModalOpen(true)
  }
  const openEdit = (s: StaffRow) => {
    setEditing(s)
    setForm({
      full_name: s.full_name, employee_code: s.employee_code, role: s.role, department: s.department || "", phone: s.phone,
      email: s.email || "", date_of_joining: s.date_of_joining, date_of_birth: s.date_of_birth || "",
      salary: s.salary == null ? "" : String(s.salary), emergency_contact: s.emergency_contact || "", address: s.address || "", notes: s.notes || "",
    })
    setModalOpen(true)
  }
  const setF = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const save = async () => {
    if (!profile?.hotel_id) return
    if (!form.full_name.trim()) return toast.error("Enter the staff member's full name")
    if (!form.phone.trim()) return toast.error("Enter a phone number")
    if (!form.date_of_joining) return toast.error("Enter the date of joining")
    if (!form.employee_code.trim()) return toast.error("Enter an employee code")
    setSaving(true)
    try {
      const payload: any = {
        full_name: form.full_name.trim(),
        employee_code: form.employee_code.trim(),
        role: form.role,
        department: form.department.trim() || null,
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        date_of_joining: form.date_of_joining,
        date_of_birth: form.date_of_birth || null,
        emergency_contact: form.emergency_contact.trim() || null,
        address: form.address.trim() || null,
        notes: form.notes.trim() || null,
      }
      if (canSalary) payload.salary = form.salary === "" ? null : parseFloat(form.salary)
      const res = editing
        ? await db.from("staff").update(payload).eq("id", editing.id).eq("hotel_id", profile.hotel_id)
        : await db.from("staff").insert({ ...payload, hotel_id: profile.hotel_id, is_active: true })
      if (res.error) {
        const dup = res.error.code === "23505"
        toast.error(dup ? "Employee code " + payload.employee_code + " is already in use. Pick a different code." : "Could not save staff member: " + res.error.message)
        return
      }
      toast.success(editing ? "Staff member updated" : "Staff member added")
      setModalOpen(false)
      load()
    } finally {
      setSaving(false)
    }
  }

  const confirmToggle = async () => {
    if (!toggling || !profile?.hotel_id) return
    const next = !toggling.is_active
    const { error } = await db.from("staff").update({ is_active: next }).eq("id", toggling.id).eq("hotel_id", profile.hotel_id)
    if (error) return toast.error("Could not update status: " + error.message)
    toast.success(toggling.full_name + (next ? " activated" : " deactivated"))
    setToggling(null)
    load()
  }

  const attChip = (s: StaffRow) => {
    if (!s.is_active) return <StatusPill tone="gray">Inactive</StatusPill>
    const st = attMap[s.id]
    if (!st) return <StatusPill tone="gray">Not marked</StatusPill>
    const m = ATT_META[st] || { label: st, tone: "gray" as const }
    return <StatusPill tone={m.tone}>{m.label}</StatusPill>
  }

  const actions = (s: StaffRow, mobile: boolean) => (
    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", alignItems: "center" }}>
      <Link href={"/staff/" + s.id} className="btn btn-secondary btn-sm" style={mobile ? { minHeight: 44 } : undefined}>View</Link>
      {canEdit && (
        <>
          <button className={"btn btn-secondary " + (mobile ? "btn-sm" : "btn-icon")} style={mobile ? { minHeight: 44 } : undefined} onClick={() => openEdit(s)} aria-label={"Edit " + s.full_name}><IcoEdit /></button>
          <button className={"btn " + (s.is_active ? "btn-danger" : "btn-secondary") + " " + (mobile ? "btn-sm" : "btn-icon")} style={mobile ? { minHeight: 44 } : undefined} onClick={() => setToggling(s)} aria-label={(s.is_active ? "Deactivate " : "Activate ") + s.full_name}><IcoPower /></button>
        </>
      )}
    </div>
  )

  return (
    <PageShell
      title="Staff"
      subtitle="Staff list with roles, contact details and today's attendance"
      actions={
        <>
          <Link href="/attendance" className="btn btn-secondary btn-sm">Attendance</Link>
          {canEdit && <button className="btn btn-primary btn-sm" onClick={openAdd}><IcoPlus /> Add staff</button>}
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14, marginBottom: 18 }}>
        <StatCard label="Total staff" value={counts.total} icon={<IcoUsers />} accent="var(--accent)" sub={counts.inactive + " inactive"} />
        <StatCard label="Active" value={counts.active} accent="var(--green)" />
        <StatCard label="Present today" value={counts.present} accent="var(--blue)" sub={"of " + counts.active + " active"} />
        {canSalary ? (
          <StatCard label="Monthly payroll" value={fmtINR.format(counts.payroll)} accent="var(--amber)" sub="Active staff" />
        ) : (
          <StatCard label="Departments" value={departments.length} accent="var(--amber)" />
        )}
      </div>

      <FilterBar>
        <div className="filter-tabs" role="tablist" aria-label="Status">
          {(["active", "inactive", "all"] as const).map((k) => (
            <button key={k} role="tab" aria-selected={activeFilter === k} className={"filter-tab" + (activeFilter === k ? " active" : "")} onClick={() => setActiveFilter(k)}>
              {k === "active" ? "Active" : k === "inactive" ? "Inactive" : "All"}
              <span className="tab-count">{k === "active" ? counts.active : k === "inactive" ? counts.inactive : counts.total}</span>
            </button>
          ))}
        </div>
        <select className="form-select" aria-label="Filter by role" style={{ width: "auto", minWidth: 150 }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="all">All roles</option>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
        <select className="form-select" aria-label="Filter by department" style={{ width: "auto", minWidth: 160 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="all">All departments</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <div className="search-wrap">
          <IcoSearch />
          <input className="search-input" placeholder="Search name, code or phone" aria-label="Search staff" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </FilterBar>

      <Panel padded={false}>
        {loading ? (
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56 }} />)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No staff found"
            description={staff.length ? "No staff match your filters. Clear a filter to see more." : "Add a staff member with the Add staff button."}
            icon={<IcoUsers />}
            action={canEdit && !staff.length ? <button className="btn btn-primary btn-sm" onClick={openAdd}><IcoPlus /> Add staff</button> : undefined}
          />
        ) : isMobile ? (
          <div>
            {filtered.map((s) => (
              <div key={s.id} style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", opacity: s.is_active ? 1 : 0.65 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <Av name={s.full_name} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{s.full_name}</div>
                    <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{s.employee_code} - {s.phone}</div>
                  </div>
                  {attChip(s)}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
                  <StatusPill tone={ROLE_TONE[s.role] || "gray"}>{ROLE_LABEL[s.role] || s.role}</StatusPill>
                  {s.department && <StatusPill tone="gray">{s.department}</StatusPill>}
                  {canSalary && s.salary != null && <span className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>{fmtINR.format(s.salary)}</span>}
                </div>
                <div style={{ marginTop: 10 }}>{actions(s, true)}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th><th>Role</th><th>Department</th><th>Contact</th><th>Joined</th>
                  {canSalary && <th style={{ textAlign: "right" }}>Salary</th>}
                  <th>Today</th><th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} style={{ opacity: s.is_active ? 1 : 0.6 }}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <Av name={s.full_name} />
                        <div style={{ minWidth: 0 }}>
                          <Link href={"/staff/" + s.id} style={{ fontWeight: 600, color: "var(--text-primary)", textDecoration: "none" }}>{s.full_name}</Link>
                          <div className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{s.employee_code}</div>
                        </div>
                      </div>
                    </td>
                    <td><StatusPill tone={ROLE_TONE[s.role] || "gray"}>{ROLE_LABEL[s.role] || s.role}</StatusPill></td>
                    <td style={{ color: "var(--text-secondary)" }}>{s.department || "-"}</td>
                    <td>
                      <div>{s.phone}</div>
                      {s.email && <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{s.email}</div>}
                    </td>
                    <td style={{ whiteSpace: "nowrap", color: "var(--text-secondary)" }}>{fmtDate(s.date_of_joining)}</td>
                    {canSalary && <td className="mono" style={{ textAlign: "right" }}>{s.salary != null ? fmtINR.format(s.salary) : "-"}</td>}
                    <td>{attChip(s)}</td>
                    <td>{actions(s, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="lg"
        title={editing ? "Edit staff member" : "Add staff member"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : editing ? "Save changes" : "Add staff"}</button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="st-name">Full name *</label>
            <input id="st-name" className="form-input" value={form.full_name} onChange={(e) => setF("full_name", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="st-code">Employee code *</label>
            <input id="st-code" className="form-input mono" value={form.employee_code} onChange={(e) => setF("employee_code", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="st-role">Role *</label>
            <select id="st-role" className="form-select" value={form.role} onChange={(e) => setF("role", e.target.value)}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="st-dept">Department</label>
            <input id="st-dept" className="form-input" list="st-dept-list" value={form.department} onChange={(e) => setF("department", e.target.value)} />
            <datalist id="st-dept-list">{departments.map((d) => <option key={d} value={d} />)}</datalist>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="st-phone">Phone *</label>
            <input id="st-phone" type="tel" className="form-input" value={form.phone} onChange={(e) => setF("phone", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="st-email">Email</label>
            <input id="st-email" type="email" className="form-input" value={form.email} onChange={(e) => setF("email", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="st-doj">Date of joining *</label>
            <input id="st-doj" type="date" className="form-input" value={form.date_of_joining} onChange={(e) => setF("date_of_joining", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="st-dob">Date of birth</label>
            <input id="st-dob" type="date" className="form-input" value={form.date_of_birth} onChange={(e) => setF("date_of_birth", e.target.value)} />
          </div>
          {canSalary && (
            <div className="form-group">
              <label className="form-label" htmlFor="st-sal">Monthly salary (INR)</label>
              <input id="st-sal" type="number" min="0" step="0.01" inputMode="decimal" className="form-input" value={form.salary} onChange={(e) => setF("salary", e.target.value)} />
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="st-emg">Emergency contact</label>
            <input id="st-emg" className="form-input" value={form.emergency_contact} onChange={(e) => setF("emergency_contact", e.target.value)} />
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="st-addr">Address</label>
            <input id="st-addr" className="form-input" value={form.address} onChange={(e) => setF("address", e.target.value)} />
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="st-notes">Notes</label>
            <textarea id="st-notes" className="form-textarea" value={form.notes} onChange={(e) => setF("notes", e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!toggling}
        onClose={() => setToggling(null)}
        title={toggling?.is_active ? "Deactivate staff member" : "Activate staff member"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setToggling(null)}>Cancel</button>
            <button className={"btn " + (toggling?.is_active ? "btn-danger" : "btn-primary")} onClick={confirmToggle}>
              {toggling?.is_active ? "Deactivate" : "Activate"}
            </button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
          {toggling?.is_active
            ? <><strong style={{ color: "var(--text-primary)" }}>{toggling?.full_name}</strong> will be hidden from attendance and active lists. Records are kept.</>
            : <><strong style={{ color: "var(--text-primary)" }}>{toggling?.full_name}</strong> will be added back to attendance and active lists.</>}
        </p>
      </Modal>
    </PageShell>
  )
}
