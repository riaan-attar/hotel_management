"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAuth } from "@/contexts/AuthContext"
import { usePermissions } from "@/hooks/usePermissions"
import { useNavCounts, type NavCounts } from "@/hooks/useNavCounts"
import { ACTIONS, type Action } from "@/config/permissions"
import { ROLE_LABELS, type Role } from "@/constants/roles"
import { CommandPalette } from "./CommandPalette"

// ─── Custom SVG Icons ──────────────────────────────────────────────────────────
// Every icon is a hand-crafted SVG path. No icon library needed.

const IconDashboard = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1.5" y="1.5" width="6" height="6" rx="1.8"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
    <rect x="9.5" y="1.5" width="6" height="6" rx="1.8"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
    <rect x="1.5" y="9.5" width="6" height="6" rx="1.8"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
    <rect x="9.5" y="9.5" width="6" height="6" rx="1.8"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round"
      fill={active ? "rgba(162,155,254,0.18)" : "none"} />
  </svg>
)

const IconBookings = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1.5" y="3.5" width="14" height="12" rx="2"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} />
    <path d="M5 2v3M12 2v3" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <path d="M1.5 7.5h14" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <path d="M5 11h2M10 11h2M5 13.5h2" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" />
  </svg>
)

const IconRooms = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1.5" y="1.5" width="14" height="14" rx="2"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} />
    <path d="M1.5 9.5h14" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <path d="M6.5 9.5v6" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <circle cx="10.5" cy="5.8" r="1.2" fill="currentColor" />
  </svg>
)

const IconGuests = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="8.5" cy="5.5" r="3" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} />
    <path d="M2 15.5c0-3.59 2.91-6.5 6.5-6.5s6.5 2.91 6.5 6.5"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
  </svg>
)

const IconBilling = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1.5" y="3.5" width="14" height="10" rx="2"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} />
    <path d="M1.5 7.5h14" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <path d="M4.5 11.5h3M9.5 11.5h3" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" />
  </svg>
)

const IconExpenses = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M8.5 1.5v14" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <path d="M5 5h4.8a2.7 2.7 0 010 5.4H5"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
    <path d="M4 5h1M4 10.4h1"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
  </svg>
)

const IconStaff = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="6" cy="5.5" r="2.5" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} />
    <circle cx="11.5" cy="5.5" r="2" stroke="currentColor" strokeWidth={active ? 1.7 : 1.4} />
    <path d="M1 15c0-2.76 2.24-5 5-5s5 2.24 5 5"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
    <path d="M13 11.5c1.66.7 2.8 2.33 2.8 4.2"
      stroke="currentColor" strokeWidth={active ? 1.7 : 1.4} strokeLinecap="round" />
  </svg>
)

const IconAttendance = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1.5" y="3.5" width="14" height="12" rx="2"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} />
    <path d="M5 2v3M12 2v3" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <path d="M1.5 7.5h14" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" />
    <path d="M5 11.5l2 2 5-3.5" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const IconAnalytics = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M2 14.5l4-5 3 2.5 4-6 3 2"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="2" cy="14.5" r="1.2" fill="currentColor" />
    <circle cx="6" cy="9.5" r="1.2" fill="currentColor" />
    <circle cx="9" cy="12" r="1.2" fill="currentColor" />
    <circle cx="13" cy="6" r="1.2" fill="currentColor" />
  </svg>
)

const IconBell = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M8.5 1.5a5 5 0 015 5v3.5l1.5 2H2l1.5-2V6.5a5 5 0 015-5z"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round" strokeLinejoin="round" />
    <path d="M6.5 14.5a2 2 0 004 0"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
  </svg>
)

const IconSettings = ({ active }: { active: boolean }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="8.5" cy="8.5" r="2.5" stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} />
    <path d="M8.5 1.5v1.5M8.5 14v1.5M1.5 8.5H3M14 8.5h1.5M3.4 3.4l1.1 1.1M12.5 12.5l1.1 1.1M3.4 13.6l1.1-1.1M12.5 4.5l1.1-1.1"
      stroke="currentColor" strokeWidth={active ? 1.9 : 1.6} strokeLinecap="round" />
  </svg>
)

const IconLogout = () => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 4.5L13.5 7.5L10 10.5" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.5 7.5H5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M5.5 2H3a1 1 0 00-1 1v9a1 1 0 001 1h2.5"
      stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
)

const IconLogo = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M9 1.5L16.5 5.5v7L9 16.5 1.5 12.5v-7L9 1.5z"
      stroke="white" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M9 1.5v15" stroke="white" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
    <path d="M1.5 5.5l7.5 5 7.5-5" stroke="white" strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
  </svg>
)

const IconMenu = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

const IconClose = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
    <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

type IconType = (p: { active: boolean }) => React.ReactElement
const sw = (a: boolean) => (a ? 1.9 : 1.6)

const IconFrontDesk: IconType = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="8.5" cy="4.2" r="2.2" stroke="currentColor" strokeWidth={sw(active)} />
    <path d="M1.5 15.5v-2.5a1.5 1.5 0 011.5-1.5h11a1.5 1.5 0 011.5 1.5v2.5" stroke="currentColor" strokeWidth={sw(active)} strokeLinecap="round" />
    <path d="M5 11.5V9.8M12 11.5V9.8M5 9.8h7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
)

const IconCalendar: IconType = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="1.5" y="3" width="14" height="12.5" rx="2" stroke="currentColor" strokeWidth={sw(active)} />
    <path d="M5 1.5v3M12 1.5v3M1.5 7h14" stroke="currentColor" strokeWidth={sw(active)} strokeLinecap="round" />
    <path d="M4.5 10h4M7 12.5h5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

const IconRoomTypes: IconType = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M8.5 1.5l7 3.5-7 3.5-7-3.5 7-3.5z" stroke="currentColor" strokeWidth={sw(active)} strokeLinejoin="round" />
    <path d="M1.5 8.5l7 3.5 7-3.5" stroke="currentColor" strokeWidth={sw(active)} strokeLinecap="round" strokeLinejoin="round" />
    <path d="M1.5 12l7 3.5 7-3.5" stroke="currentColor" strokeWidth={sw(active)} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const IconHousekeeping: IconType = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M13.5 1.5L8.5 8" stroke="currentColor" strokeWidth={sw(active)} strokeLinecap="round" />
    <path d="M5.2 8.2h6.2l1.6 6.3H3.6l1.6-6.3z" stroke="currentColor" strokeWidth={sw(active)} strokeLinejoin="round" />
    <path d="M6.5 11l-.4 3.5M8.5 11v3.5M10.5 11l.4 3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
)

const IconMaintenance: IconType = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M10.5 1.8a4 4 0 00-3.7 5.4L1.9 12.1a1.8 1.8 0 002.5 2.5l4.9-4.9a4 4 0 005.4-3.7l-2.4 2.4-2.1-.5-.5-2.1 2.4-2.4a4 4 0 00-1.6-.6z"
      stroke="currentColor" strokeWidth={sw(active)} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const IconReports: IconType = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3.5 1.5h6.2l4 4v9a1 1 0 01-1 1h-9.2a1 1 0 01-1-1v-12a1 1 0 011-1z" stroke="currentColor" strokeWidth={sw(active)} strokeLinejoin="round" />
    <path d="M9.5 1.7V5.5h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5.5 12.5v-2M8 12.5V8.5M10.5 12.5v-3.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
)

const IconAudit: IconType = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M8.5 1.5l6 2.2v4.3c0 3.5-2.5 6-6 7.5-3.5-1.5-6-4-6-7.5V3.7l6-2.2z" stroke="currentColor" strokeWidth={sw(active)} strokeLinejoin="round" />
    <path d="M5.8 7.2h5.4M5.8 9.6h3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
)

const IconSearch = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="7" cy="7" r="4.7" stroke="currentColor" strokeWidth="1.6" />
    <path d="M10.6 10.6L14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
)

// ─── Nav Structure ─────────────────────────────────────────────────────────────

type BadgeKey = keyof NavCounts
interface NavItem {
  href: string
  Icon: IconType
  label: string
  perm?: Action
  badge?: BadgeKey
}

const NAV: { section: string; items: NavItem[] }[] = [
  { section: "OVERVIEW", items: [
    { href: "/dashboard", Icon: IconDashboard, label: "Dashboard" },
  ] },
  { section: "FRONT OFFICE", items: [
    { href: "/front-desk", Icon: IconFrontDesk, label: "Front Desk", perm: ACTIONS.VIEW_BOOKINGS },
    { href: "/calendar",   Icon: IconCalendar,  label: "Calendar",   perm: ACTIONS.VIEW_BOOKINGS },
    { href: "/bookings",   Icon: IconBookings,  label: "Bookings",   perm: ACTIONS.VIEW_BOOKINGS, badge: "pendingBookings" },
    { href: "/guests",     Icon: IconGuests,    label: "Guests",     perm: ACTIONS.VIEW_GUESTS },
  ] },
  { section: "ROOMS & OPERATIONS", items: [
    { href: "/rooms",        Icon: IconRooms,        label: "Rooms",        perm: ACTIONS.VIEW_ROOMS },
    { href: "/room-types",   Icon: IconRoomTypes,    label: "Room Types",   perm: ACTIONS.VIEW_ROOMS },
    { href: "/housekeeping", Icon: IconHousekeeping, label: "Housekeeping", perm: ACTIONS.VIEW_HOUSEKEEPING, badge: "pendingHousekeeping" },
    { href: "/maintenance",  Icon: IconMaintenance,  label: "Maintenance",  perm: ACTIONS.VIEW_MAINTENANCE,  badge: "openMaintenance" },
  ] },
  { section: "FINANCE", items: [
    { href: "/billing",  Icon: IconBilling,  label: "Billing",  perm: ACTIONS.VIEW_INVOICES },
    { href: "/expenses", Icon: IconExpenses, label: "Expenses", perm: ACTIONS.VIEW_EXPENSES },
    { href: "/reports",  Icon: IconReports,  label: "Reports",  perm: ACTIONS.EXPORT_REPORTS },
  ] },
  { section: "PEOPLE", items: [
    { href: "/staff",      Icon: IconStaff,      label: "Staff",      perm: ACTIONS.VIEW_STAFF },
    { href: "/attendance", Icon: IconAttendance, label: "Attendance", perm: ACTIONS.VIEW_ATTENDANCE },
  ] },
  { section: "SYSTEM", items: [
    { href: "/analytics",     Icon: IconAnalytics, label: "Analytics",     perm: ACTIONS.VIEW_ANALYTICS },
    { href: "/notifications", Icon: IconBell,      label: "Notifications", badge: "unreadNotifications" },
    { href: "/audit-log",     Icon: IconAudit,     label: "Audit Log",     perm: ACTIONS.VIEW_AUDIT_LOG },
    { href: "/settings",      Icon: IconSettings,  label: "Settings",      perm: ACTIONS.VIEW_SETTINGS },
  ] },
]

const BOTTOM_BAR = ["/dashboard", "/front-desk", "/bookings", "/rooms"]

const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + "/")

const initials = (name?: string | null) =>
  (name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "U"

// ─── Component ─────────────────────────────────────────────────────────────────

export function Sidebar() {
  const pathname = usePathname()
  const { profile, isLoading, signOut } = useAuth()
  const { can } = usePermissions()
  const counts = useNavCounts()
  const [isMobile, setIsMobile] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  useEffect(() => { setMenuOpen(false) }, [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPaletteOpen(o => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const groups = useMemo(() => {
    if (isLoading) return []
    return NAV
      .map(g => ({ ...g, items: g.items.filter(i => !i.perm || can(i.perm)) }))
      .filter(g => g.items.length > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, profile?.role])

  const allItems = useMemo(() => groups.flatMap(g => g.items), [groups])
  const palettePages = useMemo(
    () => groups.flatMap(g => g.items.map(i => ({ href: i.href, label: i.label, group: g.section }))),
    [groups]
  )

  const handleSignOut = useCallback(async () => {
    try { await signOut() } finally { window.location.href = "/login" }
  }, [signOut])

  const badgeFor = (item: NavItem) => (item.badge ? counts[item.badge] : 0)
  const fmt = (n: number) => (n > 99 ? "99+" : String(n))

  const roleLabel = profile?.role ? ROLE_LABELS[profile.role as Role] ?? profile.role : ""
  const name = profile?.full_name || "Account"

  if (!mounted) return null

  const palette = (
    <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} pages={palettePages} />
  )

  // ── MOBILE ───────────────────────────────────────────────────────────────────
  if (isMobile) {
    const barItems = BOTTOM_BAR.map(h => allItems.find(i => i.href === h)).filter(Boolean) as NavItem[]
    return (
      <>
        {menuOpen && (
          <div
            onClick={() => setMenuOpen(false)}
            style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 300, backdropFilter: "blur(4px)" }}
          />
        )}

        {menuOpen && (
          <div
            role="dialog" aria-label="All pages"
            style={{
              position: "fixed", bottom: "60px", left: 0, right: 0,
              background: "#0d0d14", borderTop: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "20px 20px 0 0", zIndex: 400, padding: "16px 16px 8px",
              maxHeight: "75vh", overflowY: "auto", animation: "slideUp 200ms ease",
            }}
          >
            <div style={{ width: "36px", height: "4px", borderRadius: "99px", background: "rgba(255,255,255,0.2)", margin: "0 auto 16px" }} />

            <button
              onClick={() => { setMenuOpen(false); setPaletteOpen(true) }}
              aria-label="Search"
              style={{
                display: "flex", alignItems: "center", gap: "10px", width: "100%", minHeight: "44px",
                padding: "0 14px", marginBottom: "10px", borderRadius: "10px", cursor: "pointer",
                background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                color: "rgba(240,240,248,0.5)", fontSize: "13px", fontFamily: "inherit",
              }}
            >
              <IconSearch /> Search guests, bookings, pages...
            </button>

            {groups.map((group) => (
              <div key={group.section} style={{ marginBottom: "8px" }}>
                <div style={{ fontSize: "9px", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.8px", textTransform: "uppercase", padding: "8px 12px 4px" }}>
                  {group.section}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                  {group.items.map((item) => {
                    const active = isActive(pathname, item.href)
                    const { Icon } = item
                    const b = badgeFor(item)
                    return (
                      <Link
                        key={item.href} href={item.href}
                        style={{
                          display: "flex", alignItems: "center", gap: "10px", padding: "11px 12px",
                          borderRadius: "10px", textDecoration: "none", minHeight: "44px",
                          background: active ? "rgba(108,92,231,0.15)" : "rgba(255,255,255,0.04)",
                          border: "1px solid " + (active ? "rgba(108,92,231,0.3)" : "rgba(255,255,255,0.06)"),
                          color: active ? "var(--accent-light)" : "var(--text-secondary)",
                        }}
                      >
                        <span style={{ flexShrink: 0 }}><Icon active={active} /></span>
                        <span style={{ fontSize: "13px", fontWeight: active ? 600 : 500, flex: 1, minWidth: 0 }}>{item.label}</span>
                        {b > 0 && <span className="nav-badge-pill" style={{ marginLeft: 0 }}>{fmt(b)}</span>}
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}

            <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px", marginTop: "8px", background: "rgba(255,255,255,0.03)", borderRadius: "10px", border: "1px solid var(--border)" }}>
              <div style={{ width: "32px", height: "32px", borderRadius: "50%", background: "linear-gradient(135deg, #6c5ce7, #a29bfe)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: "12px", fontWeight: 700, color: "#fff" }}>
                {initials(profile?.full_name)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{roleLabel}</div>
              </div>
              <button
                onClick={handleSignOut} aria-label="Sign out"
                style={{ display: "flex", alignItems: "center", gap: "6px", minHeight: "44px", padding: "0 12px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-secondary)", fontSize: "12px", fontFamily: "inherit", cursor: "pointer" }}
              >
                <IconLogout /> Sign out
              </button>
            </div>
            <div style={{ height: "8px" }} />
          </div>
        )}

        <nav
          aria-label="Primary"
          style={{
            position: "fixed", bottom: 0, left: 0, right: 0, height: "60px",
            background: "#0d0d14", borderTop: "1px solid rgba(255,255,255,0.08)",
            display: "flex", alignItems: "center", zIndex: 200,
            paddingBottom: "env(safe-area-inset-bottom)",
          }}
        >
          {barItems.map((item) => {
            const active = isActive(pathname, item.href)
            const { Icon } = item
            const b = badgeFor(item)
            return (
              <Link
                key={item.href} href={item.href}
                style={{
                  flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                  gap: "3px", padding: "6px 4px", textDecoration: "none", minHeight: "44px", position: "relative",
                  color: active ? "var(--accent-light)" : "rgba(240,240,248,0.4)",
                }}
              >
                {active && <div style={{ position: "absolute", top: "4px", left: "50%", transform: "translateX(-50%)", width: "18px", height: "2px", background: "var(--accent)", borderRadius: "99px" }} />}
                <span style={{ position: "relative", display: "flex" }}>
                  <Icon active={active} />
                  {b > 0 && <span style={{ position: "absolute", top: -4, right: -8, minWidth: 14, height: 14, padding: "0 3px", borderRadius: 99, background: "var(--accent)", color: "#fff", fontSize: 9, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{fmt(b)}</span>}
                </span>
                <span style={{ fontSize: "9px", fontWeight: active ? 700 : 500, letterSpacing: "0.2px" }}>{item.label}</span>
              </Link>
            )
          })}

          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen} aria-label={menuOpen ? "Close menu" : "More pages"}
            style={{
              flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
              gap: "3px", padding: "6px 4px", background: "none", border: "none", cursor: "pointer", minHeight: "44px",
              color: menuOpen ? "var(--accent-light)" : "rgba(240,240,248,0.4)",
            }}
          >
            {menuOpen ? <IconClose /> : <IconMenu />}
            <span style={{ fontSize: "9px", fontWeight: 500, letterSpacing: "0.2px" }}>{menuOpen ? "Close" : "More"}</span>
          </button>
        </nav>

        {palette}
        <style>{`
          @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
          .nav-badge-pill { background: rgba(108,92,231,0.9); color: #fff; font-size: 10px; font-weight: 700; min-width: 18px; height: 17px; border-radius: 99px; display: flex; align-items: center; justify-content: center; padding: 0 5px; flex-shrink: 0; }
        `}</style>
      </>
    )
  }

  // ── DESKTOP (fixed, always expanded) ─────────────────────────────────────────
  return (
    <>
      <style>{`
        .sidebar-nav-link {
          display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 10px;
          border-radius: 8px; margin-bottom: 1px; text-decoration: none;
          color: rgba(240,240,248,0.55); background: transparent;
          transition: color 150ms ease, background 150ms ease;
          position: relative; white-space: nowrap; overflow: hidden;
        }
        .sidebar-nav-link:hover { color: rgba(240,240,248,0.92); background: rgba(255,255,255,0.05); }
        .sidebar-nav-link:focus-visible, .sidebar-btn:focus-visible { outline: 2px solid #a29bfe; outline-offset: -2px; }
        .sidebar-nav-link.active { color: #a29bfe; background: rgba(108,92,231,0.12); }
        .sidebar-nav-link.active::before {
          content: ""; position: absolute; left: 0; top: 8px; bottom: 8px; width: 2.5px;
          border-radius: 0 2px 2px 0; background: #a29bfe;
        }
        .sidebar-nav-link .icon-wrap {
          width: 28px; height: 28px; border-radius: 7px; display: flex; align-items: center;
          justify-content: center; flex-shrink: 0; transition: background 150ms ease;
        }
        .sidebar-nav-link.active .icon-wrap { background: rgba(108,92,231,0.22); }
        .sidebar-nav-link .nav-label-text { font-size: 13px; font-weight: 500; letter-spacing: -0.1px; }
        .sidebar-nav-link.active .nav-label-text { font-weight: 600; }
        .nav-badge-pill {
          margin-left: auto; background: rgba(108,92,231,0.9); color: #fff; font-size: 10px; font-weight: 700;
          min-width: 18px; height: 17px; border-radius: 99px; display: flex; align-items: center;
          justify-content: center; padding: 0 5px; flex-shrink: 0; box-shadow: 0 0 8px rgba(108,92,231,0.45);
        }
        .sidebar-glow-ring {
          position: absolute; inset: 0; border-radius: 8px; pointer-events: none; opacity: 0;
          background: radial-gradient(ellipse at 50% 0%, rgba(108,92,231,0.13) 0%, transparent 70%);
          transition: opacity 200ms ease;
        }
        .sidebar-nav-link.active .sidebar-glow-ring { opacity: 1; }
        .group-label {
          font-size: 9.5px; font-weight: 700; color: rgba(240,240,248,0.3); letter-spacing: 0.75px;
          text-transform: uppercase; padding: 14px 10px 4px; white-space: nowrap;
        }
        .sidebar-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.1) transparent; }
        .sidebar-btn { transition: background 150ms ease, color 150ms ease, border-color 150ms ease; }
        .sidebar-btn:hover { background: rgba(255,255,255,0.08); color: rgba(240,240,248,0.9); }
      `}</style>

      <aside
        aria-label="Sidebar"
        style={{
          position: "fixed", top: 0, left: 0, height: "100vh", width: "var(--sidebar-width)",
          background: "rgba(11,11,18,0.92)", backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)",
          borderRight: "1px solid rgba(255,255,255,0.065)", zIndex: 100,
          display: "flex", flexDirection: "column", overflow: "hidden",
        }}
      >
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "1px", background: "linear-gradient(90deg, transparent 0%, rgba(108,92,231,0.6) 50%, transparent 100%)" }} />

        {/* Logo */}
        <div style={{ height: "60px", display: "flex", alignItems: "center", padding: "0 16px", borderBottom: "1px solid rgba(255,255,255,0.055)", flexShrink: 0, gap: "10px" }}>
          <div style={{ width: "32px", height: "32px", borderRadius: "9px", background: "linear-gradient(135deg, #6c5ce7 0%, #a29bfe 100%)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 0 16px rgba(108,92,231,0.45), 0 2px 6px rgba(0,0,0,0.4)" }}>
            <IconLogo />
          </div>
          <div style={{ whiteSpace: "nowrap" }}>
            <div style={{ fontSize: "15px", fontWeight: 700, color: "#f0f0f8", letterSpacing: "-0.35px", lineHeight: 1.2 }}>HotelOS</div>
            <div style={{ fontSize: "10.5px", color: "rgba(240,240,248,0.38)", fontWeight: 500 }}>Management System</div>
          </div>
        </div>

        {/* Search */}
        <div style={{ padding: "12px 12px 4px", flexShrink: 0 }}>
          <button
            className="sidebar-btn"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search (Ctrl K)"
            style={{
              display: "flex", alignItems: "center", gap: "8px", width: "100%", height: "36px", padding: "0 10px",
              borderRadius: "8px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
              color: "rgba(240,240,248,0.5)", fontSize: "12.5px", fontFamily: "inherit", cursor: "pointer", textAlign: "left",
            }}
          >
            <IconSearch />
            <span style={{ flex: 1 }}>Search...</span>
            <kbd style={{ fontSize: "10px", color: "rgba(240,240,248,0.4)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "4px", padding: "1px 5px", fontFamily: "var(--font-mono, monospace)" }}>Ctrl K</kbd>
          </button>
        </div>

        {/* Nav */}
        <nav aria-label="Primary" className="sidebar-scroll" style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "0 8px 8px" }}>
          {isLoading && (
            <div aria-hidden="true" style={{ padding: "14px 10px", display: "grid", gap: "10px" }}>
              {[0, 1, 2, 3, 4, 5, 6].map(i => <div key={i} className="skeleton" style={{ height: "24px", borderRadius: "8px" }} />)}
            </div>
          )}
          {groups.map((group) => (
            <div key={group.section}>
              <div className="group-label">{group.section}</div>
              {group.items.map((item) => {
                const active = isActive(pathname, item.href)
                const { Icon } = item
                const b = badgeFor(item)
                return (
                  <Link
                    key={item.href} href={item.href}
                    className={"sidebar-nav-link" + (active ? " active" : "")}
                    aria-current={active ? "page" : undefined}
                  >
                    <div className="sidebar-glow-ring" />
                    <div className="icon-wrap"><Icon active={active} /></div>
                    <span className="nav-label-text">{item.label}</span>
                    {b > 0 && <span className="nav-badge-pill" aria-label={`${b} pending`}>{fmt(b)}</span>}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        {/* User footer */}
        <div style={{ padding: "10px 12px", borderTop: "1px solid rgba(255,255,255,0.055)", flexShrink: 0, display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ width: "32px", height: "32px", borderRadius: "50%", background: "linear-gradient(135deg, #6c5ce7 0%, #e17055 100%)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: "11px", fontWeight: 700, color: "#fff", boxShadow: "0 0 10px rgba(108,92,231,0.3)" }}>
            {initials(profile?.full_name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: "12.5px", fontWeight: 600, color: "#f0f0f8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{isLoading ? "Loading..." : name}</div>
            <div style={{ fontSize: "10.5px", color: "rgba(240,240,248,0.4)" }}>{roleLabel}</div>
          </div>
          <button
            className="sidebar-btn" onClick={handleSignOut} aria-label="Sign out" title="Sign out"
            style={{ width: "32px", height: "32px", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(240,240,248,0.5)", cursor: "pointer", flexShrink: 0 }}
          >
            <IconLogout />
          </button>
        </div>
      </aside>
      {palette}
    </>
  )
}

export default Sidebar
