"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { PageShell, Panel, StatusPill, Modal, EmptyState, FilterBar } from "@/components/admin"
import { dayBounds } from "@/lib/reports/metrics"

interface AuditRow {
  id: string; table_name: string; record_id: string | null; action: string
  old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null
  performed_by: string | null; created_at: string
}

const PAGE_SIZE = 25
const TABLES = ["bookings", "invoices", "payments", "expenses", "staff", "housekeeping_tasks", "maintenance_requests"]
const TONE: Record<string, "green" | "blue" | "red" | "gray"> = { INSERT: "green", UPDATE: "blue", DELETE: "red" }
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const fmtVal = (v: unknown): string => (v === null || v === undefined ? "null" : typeof v === "object" ? JSON.stringify(v) : String(v))
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export default function AuditLogClient() {
  const db = createClient() as any
  const { profile, isLoading: authLoading } = useAuth()
  const { can } = usePermissions()
  const allowed = can(ACTIONS.VIEW_AUDIT_LOG)

  const [rows, setRows] = useState<AuditRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [staff, setStaff] = useState<{ id: string; full_name: string | null }[]>([])
  const [selected, setSelected] = useState<AuditRow | null>(null)

  const [table, setTable] = useState("")
  const [action, setAction] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [user, setUser] = useState("")
  const [recSearch, setRecSearch] = useState("")

  const recTrim = recSearch.trim()
  const recInvalid = recTrim !== "" && !UUID_RE.test(recTrim)

  useEffect(() => {
    if (!profile?.hotel_id || !allowed) return
    db.from("profiles").select("id,full_name").eq("hotel_id", profile.hotel_id).order("full_name")
      .then(({ data }: any) => {
        setStaff(data ?? [])
        setNames((n) => ({ ...n, ...Object.fromEntries((data ?? []).map((p: any) => [p.id, p.full_name])) }))
      })
  }, [profile?.hotel_id, allowed]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    if (!profile?.hotel_id || !allowed || recInvalid) { if (recInvalid) { setRows([]); setTotal(0); setLoading(false) } return }
    setLoading(true)
    let q = db.from("audit_logs")
      .select("id,table_name,record_id,action,old_data,new_data,performed_by,created_at", { count: "exact" })
      .eq("hotel_id", profile.hotel_id)
    if (table) q = q.eq("table_name", table)
    if (action) q = q.eq("action", action)
    if (user) q = q.eq("performed_by", user)
    if (recTrim) q = q.eq("record_id", recTrim)
    if (from) q = q.gte("created_at", dayBounds(from).start)
    if (to) q = q.lt("created_at", dayBounds(to).end)
    const { data, error, count } = await q.order("created_at", { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    if (error) {
      const denied = error.code === "42501" || /permission|policy|denied|row-level/i.test(error.message)
      setError(denied ? "Access to the audit log is restricted to admins and managers by your database policy." : error.message)
      setRows([]); setTotal(0)
    } else {
      setError(null)
      setRows(data ?? [])
      setTotal(count ?? 0)
      const missing = [...new Set((data ?? []).map((r: AuditRow) => r.performed_by).filter(Boolean))] as string[]
      const need = missing.filter((id) => !(id in names))
      if (need.length) {
        const p = await db.from("profiles").select("id,full_name").in("id", need)
        if (!p.error) setNames((n) => ({ ...n, ...Object.fromEntries((p.data ?? []).map((x: any) => [x.id, x.full_name ?? ""])) }))
      }
    }
    setLoading(false)
  }, [profile?.hotel_id, allowed, table, action, user, recTrim, recInvalid, from, to, page]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!authLoading) load() }, [authLoading, load])

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(0) }
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const userName = (id: string | null) => (id ? names[id] || id.slice(0, 8) : "System")
  const hasFilters = !!(table || action || from || to || user || recTrim)

  const diff = useMemo(() => {
    if (!selected) return []
    const o = selected.old_data ?? {}, n = selected.new_data ?? {}
    if (selected.action === "UPDATE") {
      return [...new Set([...Object.keys(o), ...Object.keys(n)])].filter((k) => !same(o[k], n[k]) && k !== "updated_at").sort()
    }
    return Object.keys(selected.action === "DELETE" ? o : n).sort()
  }, [selected])

  if (authLoading) return <PageShell title="Audit log"><div className="skeleton" style={{ height: 300 }} /></PageShell>
  if (!allowed) {
    return <PageShell title="Audit log"><EmptyState title="Access denied" description="Your role does not include audit log access. Ask an admin to change it." /></PageShell>
  }

  return (
    <PageShell title="Audit log" subtitle="Who changed what on bookings, invoices, payments, expenses and staff. Entries cannot be edited.">
      <FilterBar>
        <select className="form-select" aria-label="Table" value={table} onChange={(e) => resetPage(setTable)(e.target.value)} style={{ minHeight: 40 }}>
          <option value="">All tables</option>
          {TABLES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className="form-select" aria-label="Action" value={action} onChange={(e) => resetPage(setAction)(e.target.value)} style={{ minHeight: 40 }}>
          <option value="">All actions</option>
          {["INSERT", "UPDATE", "DELETE"].map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select className="form-select" aria-label="Performed by" value={user} onChange={(e) => resetPage(setUser)(e.target.value)} style={{ minHeight: 40 }}>
          <option value="">All users</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name || s.id.slice(0, 8)}</option>)}
        </select>
        <input className="form-input" type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => resetPage(setFrom)(e.target.value)} style={{ minHeight: 40, width: "auto" }} />
        <input className="form-input" type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => resetPage(setTo)(e.target.value)} style={{ minHeight: 40, width: "auto" }} />
        <input className="form-input" aria-label="Record ID" placeholder="Record ID (uuid)" value={recSearch} onChange={(e) => resetPage(setRecSearch)(e.target.value)} style={{ minHeight: 40, width: "auto", minWidth: 220, flex: 1 }} aria-invalid={recInvalid} />
        {hasFilters && <button className="btn btn-ghost btn-sm" style={{ minHeight: 40 }} onClick={() => { setTable(""); setAction(""); setUser(""); setFrom(""); setTo(""); setRecSearch(""); setPage(0) }}>Clear</button>}
      </FilterBar>
      {recInvalid && <div style={{ fontSize: 12, color: "var(--amber)", margin: "8px 0" }}>Enter a full record UUID to search by record.</div>}

      <Panel padded={false} style={{ marginTop: 14 }}>
        {error ? (
          <EmptyState title="Could not load the audit log" description={error} action={<button className="btn btn-secondary" onClick={load}>Retry</button>} />
        ) : loading ? (
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 40 }} />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No audit entries" description={hasFilters ? "No entries match these filters. Clear a filter to see more." : "No changes have been recorded yet."} />
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Table</th><th>Record</th><th><span className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Details</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} tabIndex={0} style={{ cursor: "pointer" }} onClick={() => setSelected(r)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(r) } }}>
                    <td style={{ whiteSpace: "nowrap" }}>{new Date(r.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                    <td>{userName(r.performed_by)}</td>
                    <td><StatusPill tone={TONE[r.action] ?? "gray"}>{r.action}</StatusPill></td>
                    <td className="mono">{r.table_name}</td>
                    <td className="mono" style={{ color: "var(--text-muted)" }}>{r.record_id ? r.record_id.slice(0, 8) : "-"}</td>
                    <td style={{ color: "var(--accent-light)", fontSize: 12 }}>View</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {!error && total > 0 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            {page * PAGE_SIZE + 1}-{Math.min(total, (page + 1) * PAGE_SIZE)} of {total.toLocaleString("en-IN")}
          </span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button className="btn btn-secondary btn-sm" style={{ minHeight: 40 }} disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</button>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Page {page + 1} / {pages}</span>
            <button className="btn btn-secondary btn-sm" style={{ minHeight: 40 }} disabled={page + 1 >= pages || loading} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}

      <Modal open={!!selected} onClose={() => setSelected(null)} title="Change details" size="lg" footer={<button className="btn btn-secondary" onClick={() => setSelected(null)}>Close</button>}>
        {selected && (
          <div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 14, fontSize: 13, color: "var(--text-secondary)" }}>
              <StatusPill tone={TONE[selected.action] ?? "gray"}>{selected.action}</StatusPill>
              <span className="mono">{selected.table_name}</span>
              <span>by {userName(selected.performed_by)}</span>
              <span>{new Date(selected.created_at).toLocaleString("en-IN")}</span>
            </div>
            <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 12, overflowWrap: "anywhere" }}>Record {selected.record_id ?? "-"}</div>
            {diff.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{selected.action === "UPDATE" ? "No field changes recorded (only updated_at changed)." : "No data recorded."}</div>
            ) : (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>{selected.action === "UPDATE" ? <><th>Field</th><th>Before</th><th>After</th></> : <><th>Field</th><th>Value</th></>}</tr>
                  </thead>
                  <tbody>
                    {diff.map((k) => selected.action === "UPDATE" ? (
                      <tr key={k}>
                        <td className="mono">{k}</td>
                        <td className="mono" style={{ color: "var(--red)", overflowWrap: "anywhere" }}>{fmtVal(selected.old_data?.[k])}</td>
                        <td className="mono" style={{ color: "var(--green)", overflowWrap: "anywhere" }}>{fmtVal(selected.new_data?.[k])}</td>
                      </tr>
                    ) : (
                      <tr key={k}>
                        <td className="mono">{k}</td>
                        <td className="mono" style={{ overflowWrap: "anywhere" }}>{fmtVal((selected.action === "DELETE" ? selected.old_data : selected.new_data)?.[k])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </PageShell>
  )
}
