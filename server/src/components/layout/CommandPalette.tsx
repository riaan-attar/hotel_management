"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

export interface Palettepage {
  href: string
  label: string
  group: string
}

interface Result {
  key: string
  section: "Pages" | "Guests" | "Bookings"
  label: string
  hint?: string
  href: string
}

interface Props {
  open: boolean
  onClose: () => void
  pages: Palettepage[]
}

export function CommandPalette({ open, onClose, pages }: Props) {
  const router = useRouter()
  const db = useMemo(() => createClient() as any, [])
  const inputRef = useRef<HTMLInputElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [guests, setGuests] = useState<Result[]>([])
  const [bookings, setBookings] = useState<Result[]>([])
  const [searching, setSearching] = useState(false)
  const [index, setIndex] = useState(0)

  // open / close: focus management
  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement as HTMLElement | null
      setQuery(""); setGuests([]); setBookings([]); setIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    } else if (returnFocus.current) {
      returnFocus.current.focus?.()
      returnFocus.current = null
    }
  }, [open])

  // debounced live search
  useEffect(() => {
    const q = query.trim()
    if (!open || q.length < 2) { setGuests([]); setBookings([]); setSearching(false); return }
    setSearching(true)
    let cancelled = false
    const t = setTimeout(async () => {
      const safe = q.replace(/[%,()]/g, " ")
      try {
        const [g, b] = await Promise.all([
          db.from("guests").select("id, full_name, phone")
            .or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`).limit(5),
          db.from("bookings").select("id, booking_number, guest:guests(full_name)")
            .ilike("booking_number", `%${safe}%`).limit(5),
        ])
        if (cancelled) return
        setGuests((g.data ?? []).map((r: any) => ({
          key: "g" + r.id, section: "Guests" as const, label: r.full_name,
          hint: r.phone ?? undefined, href: `/guests/${r.id}`,
        })))
        setBookings((b.data ?? []).map((r: any) => ({
          key: "b" + r.id, section: "Bookings" as const, label: r.booking_number,
          hint: r.guest?.full_name ?? undefined, href: "/bookings",
        })))
      } catch {
        if (!cancelled) { setGuests([]); setBookings([]) }
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [query, open, db])

  const pageResults: Result[] = useMemo(() => {
    const q = query.trim().toLowerCase()
    return pages
      .filter(p => !q || p.label.toLowerCase().includes(q) || p.group.toLowerCase().includes(q))
      .map(p => ({ key: "p" + p.href, section: "Pages" as const, label: p.label, hint: p.group, href: p.href }))
  }, [pages, query])

  const results = useMemo(() => [...pageResults, ...guests, ...bookings], [pageResults, guests, bookings])

  useEffect(() => { setIndex(0) }, [query])
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${index}"]`)?.scrollIntoView({ block: "nearest" })
  }, [index])

  if (!open) return null

  const go = (r: Result | undefined) => {
    if (!r) return
    onClose()
    router.push(r.href)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose() }
    else if (e.key === "ArrowDown") { e.preventDefault(); setIndex(i => Math.min(i + 1, Math.max(results.length - 1, 0))) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex(i => Math.max(i - 1, 0)) }
    else if (e.key === "Enter") { e.preventDefault(); go(results[index]) }
    else if (e.key === "Tab") { e.preventDefault(); inputRef.current?.focus() }
  }

  const sections: Array<"Pages" | "Guests" | "Bookings"> = ["Pages", "Guests", "Bookings"]

  return (
    <div
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: "fixed", inset: 0, zIndex: 1000, background: "rgba(5,5,10,0.7)",
        backdropFilter: "blur(6px)", display: "flex", justifyContent: "center",
        alignItems: "flex-start", padding: "12vh 16px 16px",
      }}
    >
      <div
        role="dialog" aria-modal="true" aria-label="Search and navigate"
        onKeyDown={onKeyDown}
        style={{
          width: "100%", maxWidth: 560, background: "#0f0f17",
          border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14,
          boxShadow: "0 24px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(108,92,231,0.15)",
          overflow: "hidden", display: "flex", flexDirection: "column", maxHeight: "70vh",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 16px", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: "rgba(240,240,248,0.45)", flexShrink: 0 }}>
            <circle cx="7" cy="7" r="4.7" stroke="currentColor" strokeWidth="1.6" />
            <path d="M10.6 10.6L14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search pages, guests, bookings..."
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={results[index] ? "cmdk-opt-" + index : undefined}
            autoComplete="off"
            spellCheck={false}
            style={{
              flex: 1, height: 52, background: "transparent", border: "none", outline: "none",
              color: "#f0f0f8", fontSize: 15, fontFamily: "inherit",
            }}
          />
          <kbd style={{ fontSize: 10, color: "rgba(240,240,248,0.4)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 5, padding: "2px 6px", fontFamily: "var(--font-mono, monospace)" }}>Esc</kbd>
        </div>

        <div ref={listRef} id="cmdk-list" role="listbox" aria-label="Results" style={{ overflowY: "auto", padding: 8 }}>
          {results.length === 0 && (
            <div style={{ padding: "28px 12px", textAlign: "center", fontSize: 13, color: "rgba(240,240,248,0.4)" }}>
              {searching ? "Searching..." : "No results found"}
            </div>
          )}
          {sections.map(sec => {
            const items = results.filter(r => r.section === sec)
            if (!items.length) return null
            return (
              <div key={sec} role="group" aria-label={sec}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.7px", textTransform: "uppercase", color: "rgba(240,240,248,0.3)", padding: "8px 10px 4px" }}>
                  {sec}{searching && sec !== "Pages" ? "..." : ""}
                </div>
                {items.map(r => {
                  const i = results.indexOf(r)
                  const sel = i === index
                  return (
                    <div
                      key={r.key} id={"cmdk-opt-" + i} data-idx={i} role="option" aria-selected={sel}
                      onMouseMove={() => setIndex(i)}
                      onClick={() => go(r)}
                      style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
                        padding: "9px 10px", borderRadius: 8, cursor: "pointer", fontSize: 13.5,
                        color: sel ? "#a29bfe" : "rgba(240,240,248,0.85)",
                        background: sel ? "rgba(108,92,231,0.14)" : "transparent",
                      }}
                    >
                      <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
                      {r.hint && <span style={{ fontSize: 11.5, color: "rgba(240,240,248,0.38)", flexShrink: 0 }}>{r.hint}</span>}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        <div style={{ display: "flex", gap: 14, padding: "8px 14px", borderTop: "1px solid rgba(255,255,255,0.07)", fontSize: 11, color: "rgba(240,240,248,0.35)" }}>
          <span>Up/Down to move</span><span>Enter to open</span><span>Esc to close</span>
        </div>
      </div>
    </div>
  )
}

export default CommandPalette
