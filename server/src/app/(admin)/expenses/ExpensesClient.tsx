"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { ACTIONS } from "@/config/permissions"
import { EmptyState, FilterBar, Modal, PageShell, Panel, StatCard, StatusPill } from "@/components/admin"

const db = createClient() as any

const fmtINR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
const money = (n: number) => fmtINR.format(n || 0)

const pad = (n: number) => String(n).padStart(2, "0")
const ymd = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d) }
const fmtDate = (s: string) => parseYmd(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })

const PAYMENT_MODES = ["cash", "card", "upi", "bank_transfer", "razorpay", "complimentary"] as const
const MODE_LABEL: Record<string, string> = {
  cash: "Cash", card: "Card", upi: "UPI", bank_transfer: "Bank transfer", razorpay: "Razorpay", complimentary: "Complimentary",
}
const MODE_TONE: Record<string, "green" | "blue" | "amber" | "purple" | "gray"> = {
  cash: "green", card: "blue", upi: "purple", bank_transfer: "amber", razorpay: "blue", complimentary: "gray",
}
const BAR_COLORS = ["var(--accent)", "var(--green)", "var(--blue)", "var(--amber)", "var(--purple)", "var(--red)"]

interface Category { id: string; name: string }
interface Expense {
  id: string
  category_id: string
  description: string
  amount: number
  expense_date: string
  vendor_name: string | null
  payment_mode: string
  receipt_url: string | null
  notes: string | null
  category?: { name: string } | null
}
interface FormState {
  category_id: string
  description: string
  amount: string
  expense_date: string
  vendor_name: string
  payment_mode: string
  receipt_url: string
  notes: string
}

type RangeKey = "month" | "last_month" | "30d" | "all" | "custom"

const IcoPlus = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
)
const IcoDownload = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1.5v8M3.5 6.5L7 10l3.5-3.5M2 12.5h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
const IcoSearch = () => (
  <svg className="search-icon" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" /><path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
)
const IcoWallet = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><rect x="2" y="4" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M2 7h14M12 10.5h1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
)
const IcoEdit = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M9.5 2l2.5 2.5L5 11.5 2 12l.5-3L9.5 2z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
)
const IcoTrash = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" fill="none"><path d="M2.5 4h9M5.5 4V2.5h3V4M3.5 4l.5 8h6l.5-8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
)

function csvCell(v: unknown) {
  const s = v == null ? "" : String(v)
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

export default function ExpensesClient() {
  const { profile } = useAuth()
  const { can } = usePermissions()
  const canEdit = can(ACTIONS.EDIT_EXPENSES)
  const canDelete = can(ACTIONS.DELETE_EXPENSES)

  const today = useMemo(() => new Date(), [])
  const todayStr = ymd(today)
  const monthStart = ymd(new Date(today.getFullYear(), today.getMonth(), 1))

  const [isMobile, setIsMobile] = useState(false)
  const [loading, setLoading] = useState(true)
  const [categories, setCategories] = useState<Category[]>([])
  const [rows, setRows] = useState<Expense[]>([])
  const [statRows, setStatRows] = useState<{ amount: number; expense_date: string; category: { name: string } | null }[]>([])

  const [range, setRange] = useState<RangeKey>("month")
  const [customFrom, setCustomFrom] = useState(monthStart)
  const [customTo, setCustomTo] = useState(todayStr)
  const [catFilter, setCatFilter] = useState("all")
  const [search, setSearch] = useState("")

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [form, setForm] = useState<FormState>(blankForm("", todayStr))
  const [newCat, setNewCat] = useState("")
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<Expense | null>(null)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const { from, to } = useMemo(() => {
    if (range === "month") return { from: monthStart, to: todayStr }
    if (range === "last_month") {
      const s = new Date(today.getFullYear(), today.getMonth() - 1, 1)
      const e = new Date(today.getFullYear(), today.getMonth(), 0)
      return { from: ymd(s), to: ymd(e) }
    }
    if (range === "30d") return { from: ymd(addDays(today, -29)), to: todayStr }
    if (range === "custom") return { from: customFrom, to: customTo }
    return { from: "", to: "" }
  }, [range, customFrom, customTo, monthStart, todayStr, today])

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    setLoading(true)
    try {
      let q = db
        .from("expenses")
        .select("id, category_id, description, amount, expense_date, vendor_name, payment_mode, receipt_url, notes, category:expense_categories(name)")
        .eq("hotel_id", profile.hotel_id)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(1000)
      if (from) q = q.gte("expense_date", from)
      if (to) q = q.lte("expense_date", to)

      const statFrom = monthStart < ymd(addDays(today, -29)) ? monthStart : ymd(addDays(today, -29))
      const [exp, cats, stats] = await Promise.all([
        q,
        db.from("expense_categories").select("id, name").eq("hotel_id", profile.hotel_id).eq("is_active", true).order("name"),
        db.from("expenses").select("amount, expense_date, category:expense_categories(name)")
          .eq("hotel_id", profile.hotel_id).gte("expense_date", statFrom).lte("expense_date", todayStr).limit(5000),
      ])
      if (exp.error) toast.error("Could not load expenses: " + exp.error.message)
      if (cats.error) toast.error("Could not load categories: " + cats.error.message)
      if (stats.error) toast.error("Could not load expense totals: " + stats.error.message)
      setRows(((exp.data as any[]) || []).map((r) => ({ ...r, amount: Number(r.amount) })))
      setCategories((cats.data as Category[]) || [])
      setStatRows(((stats.data as any[]) || []).map((r) => ({ ...r, amount: Number(r.amount) })))
    } catch (e: any) {
      toast.error("Could not load expenses: " + (e?.message || "no details returned") + ". Refresh to try again.")
    } finally {
      setLoading(false)
    }
  }, [profile?.hotel_id, from, to, monthStart, todayStr, today])

  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (catFilter !== "all" && r.category_id !== catFilter) return false
      if (!s) return true
      return (
        r.description.toLowerCase().includes(s) ||
        (r.vendor_name || "").toLowerCase().includes(s) ||
        (r.category?.name || "").toLowerCase().includes(s) ||
        (r.notes || "").toLowerCase().includes(s)
      )
    })
  }, [rows, catFilter, search])

  const stats = useMemo(() => {
    const month = statRows.filter((r) => r.expense_date >= monthStart)
    const monthTotal = month.reduce((a, r) => a + r.amount, 0)
    const todayTotal = statRows.filter((r) => r.expense_date === todayStr).reduce((a, r) => a + r.amount, 0)
    const byCat: Record<string, number> = {}
    month.forEach((r) => { const n = r.category?.name || "Uncategorised"; byCat[n] = (byCat[n] || 0) + r.amount })
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0]
    return { monthTotal, todayTotal, top, monthCount: month.length }
  }, [statRows, monthStart, todayStr])

  const breakdown = useMemo(() => {
    const m: Record<string, number> = {}
    filtered.forEach((r) => { const n = r.category?.name || "Uncategorised"; m[n] = (m[n] || 0) + r.amount })
    const total = Object.values(m).reduce((a, b) => a + b, 0)
    return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([name, amt]) => ({ name, amt, pct: total ? (amt / total) * 100 : 0 }))
  }, [filtered])

  const trend = useMemo(() => {
    const map: Record<string, number> = {}
    statRows.forEach((r) => { map[r.expense_date] = (map[r.expense_date] || 0) + r.amount })
    return Array.from({ length: 30 }, (_, i) => {
      const d = addDays(today, i - 29)
      const k = ymd(d)
      return { day: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), amount: map[k] || 0 }
    })
  }, [statRows, today])

  const filteredTotal = filtered.reduce((a, r) => a + r.amount, 0)

  function blankForm(cat: string, date: string): FormState {
    return { category_id: cat, description: "", amount: "", expense_date: date, vendor_name: "", payment_mode: "cash", receipt_url: "", notes: "" }
  }

  const openAdd = () => {
    setEditing(null)
    setNewCat("")
    setForm(blankForm(categories[0]?.id || "", todayStr))
    setModalOpen(true)
  }
  const openEdit = (e: Expense) => {
    setEditing(e)
    setNewCat("")
    setForm({
      category_id: e.category_id, description: e.description, amount: String(e.amount), expense_date: e.expense_date,
      vendor_name: e.vendor_name || "", payment_mode: e.payment_mode, receipt_url: e.receipt_url || "", notes: e.notes || "",
    })
    setModalOpen(true)
  }

  const save = async () => {
    if (!profile?.hotel_id) return
    const amount = parseFloat(form.amount)
    if (!form.description.trim()) return toast.error("Enter a description")
    if (!amount || amount <= 0) return toast.error("Enter a valid amount")
    if (!form.expense_date) return toast.error("Select a date")
    setSaving(true)
    try {
      let categoryId = form.category_id
      if (categoryId === "__new") {
        const name = newCat.trim()
        if (!name) { setSaving(false); return toast.error("Enter a category name") }
        const { data, error } = await db.from("expense_categories").insert({ hotel_id: profile.hotel_id, name }).select("id").single()
        if (error) { setSaving(false); return toast.error("Could not create category: " + error.message) }
        categoryId = data.id
      }
      if (!categoryId) { setSaving(false); return toast.error("Select a category") }
      const payload: any = {
        category_id: categoryId,
        description: form.description.trim(),
        amount,
        expense_date: form.expense_date,
        vendor_name: form.vendor_name.trim() || null,
        payment_mode: form.payment_mode,
        receipt_url: form.receipt_url.trim() || null,
        notes: form.notes.trim() || null,
      }
      const res = editing
        ? await db.from("expenses").update(payload).eq("id", editing.id).eq("hotel_id", profile.hotel_id)
        : await db.from("expenses").insert({ ...payload, hotel_id: profile.hotel_id, recorded_by: profile.id })
      if (res.error) { toast.error("Could not save expense: " + res.error.message); return }
      toast.success(editing ? "Expense updated" : "Expense added")
      setModalOpen(false)
      load()
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleting || !profile?.hotel_id) return
    const { error } = await db.from("expenses").delete().eq("id", deleting.id).eq("hotel_id", profile.hotel_id)
    if (error) return toast.error("Could not delete expense: " + error.message)
    toast.success("Expense deleted")
    setDeleting(null)
    load()
  }

  const exportCsv = () => {
    if (!filtered.length) return toast.error("No expenses to export with the current filters")
    const head = ["Date", "Category", "Description", "Vendor", "Payment mode", "Amount", "Notes"]
    const lines = [head.join(",")].concat(
      filtered.map((r) =>
        [r.expense_date, r.category?.name || "", r.description, r.vendor_name || "", MODE_LABEL[r.payment_mode] || r.payment_mode, r.amount, r.notes || ""]
          .map(csvCell).join(",")
      )
    )
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "expenses_" + (from || "all") + "_" + (to || "all") + ".csv"
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Exported " + filtered.length + " rows")
  }

  const setF = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const rangeTabs: { k: RangeKey; l: string }[] = [
    { k: "month", l: "This month" }, { k: "last_month", l: "Last month" }, { k: "30d", l: "30 days" },
    { k: "all", l: "All time" }, { k: "custom", l: "Custom" },
  ]

  return (
    <PageShell
      title="Expenses"
      subtitle="Spending by category, vendor and payment mode"
      actions={
        <>
          <button className="btn btn-secondary btn-sm" onClick={exportCsv}><IcoDownload /> Export CSV</button>
          {canEdit && <button className="btn btn-primary btn-sm" onClick={openAdd}><IcoPlus /> Add expense</button>}
        </>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14, marginBottom: 18 }}>
        <StatCard label="This month" value={money(stats.monthTotal)} icon={<IcoWallet />} accent="var(--accent)" sub={stats.monthCount + " expenses"} />
        <StatCard label="Today" value={money(stats.todayTotal)} accent="var(--blue)" sub={fmtDate(todayStr)} />
        <StatCard label="Top category" value={stats.top ? stats.top[0] : "-"} accent="var(--amber)" sub={stats.top ? money(stats.top[1]) + " this month" : "No spend yet"} />
        <StatCard label="In view" value={filtered.length} accent="var(--green)" sub={money(filteredTotal) + " total"} />
      </div>

      <FilterBar>
        <div className="filter-tabs" role="tablist" aria-label="Date range">
          {rangeTabs.map((t) => (
            <button key={t.k} role="tab" aria-selected={range === t.k} className={"filter-tab" + (range === t.k ? " active" : "")} onClick={() => setRange(t.k)}>{t.l}</button>
          ))}
        </div>
        <select className="form-select" aria-label="Filter by category" style={{ width: "auto", minWidth: 160 }} value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="search-wrap">
          <IcoSearch />
          <input className="search-input" placeholder="Search description or vendor" aria-label="Search expenses" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </FilterBar>

      {range === "custom" && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
          <input type="date" className="form-input" aria-label="From date" style={{ width: "auto" }} value={customFrom} max={customTo} onChange={(e) => setCustomFrom(e.target.value)} />
          <span style={{ color: "var(--text-muted)", fontSize: 12 }}>to</span>
          <input type="date" className="form-input" aria-label="To date" style={{ width: "auto" }} value={customTo} min={customFrom} onChange={(e) => setCustomTo(e.target.value)} />
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "minmax(0, 1fr) 340px", gap: 16, alignItems: "start" }}>
        <Panel padded={false} title="Expense ledger" subtitle={filtered.length + " records, " + money(filteredTotal)}>
          {loading ? (
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 48 }} />)}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No expenses to show"
              description={rows.length ? "No expenses match your filters. Clear a filter to see more." : "No expenses in this period. Add one with the Add expense button."}
              icon={<IcoWallet />}
              action={canEdit ? <button className="btn btn-primary btn-sm" onClick={openAdd}><IcoPlus /> Add expense</button> : undefined}
            />
          ) : isMobile ? (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {filtered.map((r) => (
                <div key={r.id} style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, overflowWrap: "anywhere" }}>{r.description}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                        {fmtDate(r.expense_date)}{r.vendor_name ? " - " + r.vendor_name : ""}
                      </div>
                    </div>
                    <div className="mono" style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{money(r.amount)}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <StatusPill tone="purple">{r.category?.name || "Uncategorised"}</StatusPill>
                    <StatusPill tone={MODE_TONE[r.payment_mode] || "gray"}>{MODE_LABEL[r.payment_mode] || r.payment_mode}</StatusPill>
                    <div style={{ flex: 1 }} />
                    {canEdit && <button className="btn btn-secondary btn-sm" style={{ minHeight: 44 }} onClick={() => openEdit(r)} aria-label="Edit expense"><IcoEdit /></button>}
                    {canDelete && <button className="btn btn-danger btn-sm" style={{ minHeight: 44 }} onClick={() => setDeleting(r)} aria-label="Delete expense"><IcoTrash /></button>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr><th>Date</th><th>Description</th><th>Category</th><th>Vendor</th><th>Mode</th><th style={{ textAlign: "right" }}>Amount</th>{(canEdit || canDelete) && <th style={{ width: 90 }} />}</tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: "nowrap", color: "var(--text-secondary)" }}>{fmtDate(r.expense_date)}</td>
                      <td style={{ maxWidth: 260 }}>
                        <div style={{ fontWeight: 500 }}>{r.description}</div>
                        {r.notes && <div style={{ fontSize: 11.5, color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.notes}</div>}
                      </td>
                      <td><StatusPill tone="purple">{r.category?.name || "Uncategorised"}</StatusPill></td>
                      <td style={{ color: "var(--text-secondary)" }}>{r.vendor_name || "-"}</td>
                      <td><StatusPill tone={MODE_TONE[r.payment_mode] || "gray"}>{MODE_LABEL[r.payment_mode] || r.payment_mode}</StatusPill></td>
                      <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>{money(r.amount)}</td>
                      {(canEdit || canDelete) && (
                        <td>
                          <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                            {canEdit && <button className="btn btn-secondary btn-icon" onClick={() => openEdit(r)} aria-label={"Edit " + r.description}><IcoEdit /></button>}
                            {canDelete && <button className="btn btn-danger btn-icon" onClick={() => setDeleting(r)} aria-label={"Delete " + r.description}><IcoTrash /></button>}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <Panel title="Category breakdown" subtitle="Based on current filters">
            {breakdown.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No data to show.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {breakdown.map((b, i) => (
                  <div key={b.name}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 5, gap: 8 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</span>
                      <span className="mono" style={{ color: "var(--text-secondary)", whiteSpace: "nowrap" }}>{money(b.amt)} ({b.pct.toFixed(0)}%)</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 99, background: "var(--ov-2)" }}>
                      <div style={{ height: "100%", width: Math.max(b.pct, 2) + "%", borderRadius: 99, background: BAR_COLORS[i % BAR_COLORS.length] }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="30-day trend" subtitle="Daily spend">
            <div style={{ width: "100%", height: 170 }} role="img" aria-label="Daily expenses over the last 30 days">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="expTrend" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6c5ce7" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#6c5ce7" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--ov-2)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "#8b8ba0", fontSize: 10 }} tickLine={false} axisLine={false} interval={6} />
                  <YAxis tick={{ fill: "#8b8ba0", fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ background: "var(--bg-modal)", border: "1px solid var(--ov-3)", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: any) => [money(Number(v)), "Spend"]}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#a29bfe" strokeWidth={2} fill="url(#expTrend)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit expense" : "Add expense"}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : editing ? "Save changes" : "Add expense"}</button>
          </>
        }
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="ex-desc">Description *</label>
            <input id="ex-desc" className="form-input" value={form.description} onChange={(e) => setF("description", e.target.value)} placeholder="e.g. Kitchen gas cylinders" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ex-cat">Category *</label>
            <select id="ex-cat" className="form-select" value={form.category_id} onChange={(e) => setF("category_id", e.target.value)}>
              <option value="">Select category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="__new">+ New category...</option>
            </select>
          </div>
          {form.category_id === "__new" ? (
            <div className="form-group">
              <label className="form-label" htmlFor="ex-newcat">New category name *</label>
              <input id="ex-newcat" className="form-input" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label" htmlFor="ex-mode">Payment mode</label>
              <select id="ex-mode" className="form-select" value={form.payment_mode} onChange={(e) => setF("payment_mode", e.target.value)}>
                {PAYMENT_MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
              </select>
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="ex-amt">Amount (INR) *</label>
            <input id="ex-amt" type="number" min="0" step="0.01" inputMode="decimal" className="form-input" value={form.amount} onChange={(e) => setF("amount", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ex-date">Date *</label>
            <input id="ex-date" type="date" className="form-input" value={form.expense_date} onChange={(e) => setF("expense_date", e.target.value)} />
          </div>
          {form.category_id === "__new" && (
            <div className="form-group">
              <label className="form-label" htmlFor="ex-mode2">Payment mode</label>
              <select id="ex-mode2" className="form-select" value={form.payment_mode} onChange={(e) => setF("payment_mode", e.target.value)}>
                {PAYMENT_MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
              </select>
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="ex-vendor">Vendor</label>
            <input id="ex-vendor" className="form-input" value={form.vendor_name} onChange={(e) => setF("vendor_name", e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ex-rec">Receipt URL</label>
            <input id="ex-rec" type="url" className="form-input" value={form.receipt_url} onChange={(e) => setF("receipt_url", e.target.value)} placeholder="https://" />
          </div>
          <div className="form-group" style={{ gridColumn: "1 / -1" }}>
            <label className="form-label" htmlFor="ex-notes">Notes</label>
            <textarea id="ex-notes" className="form-textarea" value={form.notes} onChange={(e) => setF("notes", e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete expense"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={confirmDelete}>Delete</button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
          Delete <strong style={{ color: "var(--text-primary)" }}>{deleting?.description}</strong> ({deleting ? money(deleting.amount) : ""})? This cannot be undone.
        </p>
      </Modal>
    </PageShell>
  )
}
