"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { toast } from "sonner"
import { PageShell, Panel, EmptyState, Modal, StatusPill, type PillTone } from "@/components/admin"

interface Notif {
  id: string
  title: string
  message: string | null
  type: string | null
  link: string | null
  is_read: boolean
  created_at: string
}

const TYPE_TONE: Record<string, PillTone> = { info: "blue", warning: "amber", error: "red", success: "green" }
const TYPE_COLOR: Record<string, string> = { info: "var(--blue)", warning: "var(--amber)", error: "var(--red)", success: "var(--green)" }

const timeAgo = (iso: string) => {
  const d = new Date(iso)
  const mins = Math.floor((Date.now() - d.getTime()) / 60000)
  if (mins < 1) return "Just now"
  if (mins < 60) return mins + "m ago"
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return hrs + "h ago"
  const days = Math.floor(hrs / 24)
  if (days === 1) return "Yesterday"
  if (days < 7) return days + "d ago"
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
}

const BellIcon = () => (
  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
  </svg>
)

export default function NotificationsClient() {
  const { profile } = useAuth()
  const router = useRouter()
  const db = createClient() as any
  const [notifs, setNotifs] = useState<Notif[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<"all" | "unread">("all")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [selected, setSelected] = useState<Notif | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    setLoading(true)
    const { data, error } = await db
      .from("notifications")
      .select("id, title, message, type, link, is_read, created_at")
      .eq("hotel_id", profile.hotel_id)
      .or(`profile_id.eq.${profile.id},profile_id.is.null`)
      .order("created_at", { ascending: false })
      .limit(200)
    if (error) { console.error(error); toast.error("Could not load notifications: " + error.message) }
    setNotifs(data ?? [])
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.hotel_id, profile?.id])

  useEffect(() => { load() }, [load])

  const unreadCount = notifs.filter((n) => !n.is_read).length
  const types = useMemo(() => Array.from(new Set(notifs.map((n) => n.type || "info"))), [notifs])
  const displayed = notifs.filter((n) => (filter === "all" || !n.is_read) && (typeFilter === "all" || (n.type || "info") === typeFilter))

  async function markRead(n: Notif) {
    if (n.is_read) return true
    const { error } = await db.from("notifications").update({ is_read: true }).eq("id", n.id).eq("hotel_id", profile!.hotel_id)
    if (error) { toast.error("Could not mark as read: " + error.message); return false }
    setNotifs((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)))
    return true
  }

  async function markAllRead() {
    if (!profile?.hotel_id || unreadCount === 0) return
    setBusy(true)
    const ids = notifs.filter((n) => !n.is_read).map((n) => n.id)
    const { error } = await db.from("notifications").update({ is_read: true }).in("id", ids).eq("hotel_id", profile.hotel_id)
    setBusy(false)
    if (error) { toast.error("Could not mark all as read: " + error.message); return }
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })))
    toast.success(`${ids.length} notification${ids.length === 1 ? "" : "s"} marked as read`)
  }

  async function open(n: Notif) {
    setSelected(n)
    await markRead(n)
  }

  const actions = (
    <>
      <button className="btn btn-secondary btn-sm" onClick={load} disabled={loading}>Refresh</button>
      <button className="btn btn-primary btn-sm" onClick={markAllRead} disabled={busy || unreadCount === 0}>Mark all read</button>
    </>
  )

  return (
    <PageShell title="Notifications" subtitle={unreadCount ? `${unreadCount} unread` : "No unread notifications"} actions={actions}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14, alignItems: "center" }}>
        <div className="filter-tabs" role="tablist" aria-label="Read status">
          <button role="tab" aria-selected={filter === "all"} className={"filter-tab" + (filter === "all" ? " active" : "")} onClick={() => setFilter("all")}>All ({notifs.length})</button>
          <button role="tab" aria-selected={filter === "unread"} className={"filter-tab" + (filter === "unread" ? " active" : "")} onClick={() => setFilter("unread")}>Unread ({unreadCount})</button>
        </div>
        {types.length > 1 && (
          <select className="form-select" style={{ width: "auto", minHeight: 36 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by type">
            <option value="all">All types</option>
            {types.map((t) => <option key={t} value={t} style={{ textTransform: "capitalize" }}>{t}</option>)}
          </select>
        )}
      </div>

      <Panel padded={false}>
        {loading ? (
          <div style={{ padding: 18, display: "grid", gap: 10 }} aria-busy="true">
            {[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 60 }} />)}
          </div>
        ) : displayed.length === 0 ? (
          <EmptyState
            icon={<BellIcon />}
            title={filter === "unread" ? "No unread notifications" : "No notifications yet"}
            description={filter === "unread" ? "All notifications have been read." : "Alerts for bookings, payments and daily operations show up here."}
          />
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {displayed.map((n) => {
              const t = n.type || "info"
              return (
                <li key={n.id} style={{ borderBottom: "1px solid var(--border)" }}>
                  <button
                    onClick={() => open(n)}
                    style={{
                      display: "flex", gap: 12, alignItems: "flex-start", width: "100%", textAlign: "left", cursor: "pointer",
                      padding: "14px 18px", minHeight: 56, background: n.is_read ? "transparent" : "rgba(108,92,231,0.06)",
                      border: 0, color: "inherit", font: "inherit",
                    }}
                  >
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", marginTop: 6, flexShrink: 0, background: n.is_read ? "transparent" : TYPE_COLOR[t] || "var(--accent)", border: n.is_read ? "1px solid var(--border-hover)" : "none" }} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13.5, fontWeight: n.is_read ? 500 : 600, color: "var(--text-primary)" }}>{n.title}</span>
                        <StatusPill tone={TYPE_TONE[t] || "gray"}>{t}</StatusPill>
                      </span>
                      {n.message && <span style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 3, lineHeight: 1.45, overflow: "hidden", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", display: "-webkit-box" } as any}>{n.message}</span>}
                    </span>
                    <span style={{ fontSize: 11.5, color: "var(--text-muted)", whiteSpace: "nowrap", marginTop: 2 }}>{timeAgo(n.created_at)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? ""}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setSelected(null)}>Close</button>
            {selected?.link && (
              <button className="btn btn-primary" onClick={() => { const l = selected.link!; setSelected(null); router.push(l) }}>Open</button>
            )}
          </>
        }
      >
        {selected && (
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <StatusPill tone={TYPE_TONE[selected.type || "info"] || "gray"}>{selected.type || "info"}</StatusPill>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{new Date(selected.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
            </div>
            <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6, margin: 0, whiteSpace: "pre-wrap" }}>{selected.message || "No further details."}</p>
          </div>
        )}
      </Modal>
    </PageShell>
  )
}
