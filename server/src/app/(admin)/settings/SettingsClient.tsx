"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { toast } from "sonner"
import { PageShell, Panel, Modal, EmptyState } from "@/components/admin"

interface HotelForm {
  name: string; address: string; city: string; state: string
  phone: string; email: string; gstin: string
  check_in_time: string; check_out_time: string; currency: string
}
interface SettingsForm {
  id: string | null
  gst_rate: string; invoice_prefix: string; booking_prefix: string
  auto_checkout_enabled: boolean; auto_checkout_time: string
  whatsapp_enabled: boolean; whatsapp_api_key: string; razorpay_enabled: boolean
}

const EMPTY_HOTEL: HotelForm = { name: "", address: "", city: "", state: "", phone: "", email: "", gstin: "", check_in_time: "14:00", check_out_time: "11:00", currency: "INR" }
const EMPTY_SETTINGS: SettingsForm = {
  id: null, gst_rate: "12", invoice_prefix: "INV", booking_prefix: "BK",
  auto_checkout_enabled: false, auto_checkout_time: "12:00",
  whatsapp_enabled: false, whatsapp_api_key: "", razorpay_enabled: false,
}
const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED"]
const hhmm = (t: string | null | undefined, fallback: string) => (t ? String(t).slice(0, 5) : fallback)
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

function Field({ label, hint, children, id }: { label: string; hint?: string; children: ReactNode; id: string }) {
  return (
    <div className="form-group" style={{ marginBottom: 0 }}>
      <label className="form-label" htmlFor={id}>{label}</label>
      {children}
      {hint && <div style={{ fontSize: 11.5, color: "var(--text-muted)", marginTop: 5 }}>{hint}</div>}
    </div>
  )
}

function Toggle({ id, label, description, checked, disabled, onChange }: { id: string; label: string; description?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "10px 0", minHeight: 44 }}>
      <label htmlFor={id} style={{ cursor: disabled ? "default" : "pointer", flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--text-primary)" }}>{label}</div>
        {description && <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{description}</div>}
      </label>
      <button
        id={id} type="button" role="switch" aria-checked={checked} disabled={disabled}
        onClick={() => onChange(!checked)}
        style={{
          width: 44, height: 24, borderRadius: 12, border: "1px solid var(--border-hover)", padding: 2, flexShrink: 0,
          background: checked ? "var(--accent)" : "var(--bg-elevated)", cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1, transition: "background 150ms ease", display: "flex", justifyContent: checked ? "flex-end" : "flex-start",
        }}
      >
        <span style={{ width: 18, height: 18, borderRadius: "50%", background: "#fff", display: "block" }} />
      </button>
    </div>
  )
}

export default function SettingsClient() {
  const { profile } = useAuth()
  const db = createClient() as any
  const [hotel, setHotel] = useState<HotelForm>(EMPTY_HOTEL)
  const [st, setSt] = useState<SettingsForm>(EMPTY_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)

  const canEdit = profile?.role === "admin" || profile?.role === "manager"

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener("resize", check)
    return () => window.removeEventListener("resize", check)
  }, [])

  const load = useCallback(async () => {
    if (!profile?.hotel_id) return
    setLoading(true); setLoadError(null)
    const [h, s] = await Promise.all([
      db.from("hotels").select("name, address, city, state, phone, email, gstin, check_in_time, check_out_time, currency").eq("id", profile.hotel_id).maybeSingle(),
      db.from("settings").select("id, gst_rate, invoice_prefix, booking_prefix, auto_checkout_enabled, auto_checkout_time, whatsapp_enabled, whatsapp_api_key, razorpay_enabled").eq("hotel_id", profile.hotel_id).maybeSingle(),
    ])
    if (h.error || s.error) {
      const msg = (h.error || s.error).message
      console.error("Settings load failed", h.error, s.error)
      setLoadError(msg); toast.error("Could not load settings: " + msg)
    }
    if (h.data) {
      const d = h.data
      setHotel({
        name: d.name ?? "", address: d.address ?? "", city: d.city ?? "", state: d.state ?? "",
        phone: d.phone ?? "", email: d.email ?? "", gstin: d.gstin ?? "",
        check_in_time: hhmm(d.check_in_time, "14:00"), check_out_time: hhmm(d.check_out_time, "11:00"), currency: d.currency ?? "INR",
      })
    }
    if (s.data) {
      const d = s.data
      setSt({
        id: d.id, gst_rate: String(d.gst_rate ?? "12"), invoice_prefix: d.invoice_prefix ?? "INV", booking_prefix: d.booking_prefix ?? "BK",
        auto_checkout_enabled: !!d.auto_checkout_enabled, auto_checkout_time: hhmm(d.auto_checkout_time, "12:00"),
        whatsapp_enabled: !!d.whatsapp_enabled, whatsapp_api_key: d.whatsapp_api_key ?? "", razorpay_enabled: !!d.razorpay_enabled,
      })
    }
    setDirty(false); setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.hotel_id])

  useEffect(() => { load() }, [load])

  const setH = (k: keyof HotelForm, v: string) => { setHotel((p) => ({ ...p, [k]: v })); setDirty(true) }
  const setS = <K extends keyof SettingsForm>(k: K, v: SettingsForm[K]) => { setSt((p) => ({ ...p, [k]: v })); setDirty(true) }

  function validate(): string | null {
    if (!hotel.name.trim()) return "Hotel name is required"
    if (hotel.email && !/^\S+@\S+\.\S+$/.test(hotel.email)) return "Enter a valid email address"
    if (hotel.gstin && !GSTIN_RE.test(hotel.gstin.trim().toUpperCase())) return "GSTIN format is invalid (15 characters)"
    const gst = Number(st.gst_rate)
    if (st.gst_rate === "" || isNaN(gst) || gst < 0 || gst > 100) return "GST rate must be between 0 and 100"
    if (!st.invoice_prefix.trim() || !st.booking_prefix.trim()) return "Invoice and booking prefixes are required"
    return null
  }

  async function save() {
    if (!profile?.hotel_id) return
    const problem = validate()
    if (problem) { toast.error(problem); setConfirmOpen(false); return }
    setSaving(true)
    const hid = profile.hotel_id
    const hotelRes = await db.from("hotels").update({
      name: hotel.name.trim(), address: hotel.address.trim() || null, city: hotel.city.trim() || null, state: hotel.state.trim() || null,
      phone: hotel.phone.trim() || null, email: hotel.email.trim() || null, gstin: hotel.gstin.trim().toUpperCase() || null,
      check_in_time: hotel.check_in_time + ":00", check_out_time: hotel.check_out_time + ":00", currency: hotel.currency,
    }).eq("id", hid).select("id")

    const payload = {
      gst_rate: Number(st.gst_rate), invoice_prefix: st.invoice_prefix.trim(), booking_prefix: st.booking_prefix.trim(),
      auto_checkout_enabled: st.auto_checkout_enabled, auto_checkout_time: st.auto_checkout_time + ":00",
      whatsapp_enabled: st.whatsapp_enabled, whatsapp_api_key: st.whatsapp_api_key.trim() || null, razorpay_enabled: st.razorpay_enabled,
    }
    const setRes = st.id
      ? await db.from("settings").update(payload).eq("id", st.id).eq("hotel_id", hid).select("id")
      : await db.from("settings").insert({ ...payload, hotel_id: hid }).select("id")

    setSaving(false); setConfirmOpen(false)
    const err = hotelRes.error || setRes.error
    if (err) { console.error("Settings save failed", err); toast.error("Could not save settings: " + err.message); return }
    if (!hotelRes.data?.length || !setRes.data?.length) {
      toast.error("Nothing was saved. Your role may not allow changing settings. Ask an admin."); return
    }
    if (!st.id) setSt((p) => ({ ...p, id: setRes.data[0].id }))
    setDirty(false)
    toast.success("Settings saved")
  }

  const grid2 = { display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 16 } as const
  const readOnly = !canEdit

  const actions = canEdit ? (
    <>
      <button className="btn btn-secondary btn-sm" onClick={load} disabled={loading || saving || !dirty}>Discard</button>
      <button className="btn btn-primary btn-sm" onClick={() => setConfirmOpen(true)} disabled={loading || saving || !dirty}>
        {saving ? "Saving..." : "Save changes"}
      </button>
    </>
  ) : undefined

  return (
    <PageShell title="Settings" subtitle="Hotel profile, billing and automation" actions={actions}>
      {loading ? (
        <div style={{ display: "grid", gap: 14, maxWidth: 860 }} aria-busy="true">
          {[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 220, borderRadius: 12 }} />)}
        </div>
      ) : loadError && !hotel.name ? (
        <Panel><EmptyState title="Settings unavailable" description={loadError} action={<button className="btn btn-primary btn-sm" onClick={load}>Retry</button>} /></Panel>
      ) : (
        <div style={{ display: "grid", gap: 14, maxWidth: 860 }}>
          {readOnly && (
            <div role="status" style={{ padding: "10px 14px", borderRadius: "var(--radius-sm)", background: "var(--amber-bg)", border: "1px solid var(--amber-border)", color: "var(--amber)", fontSize: 13 }}>
              You have view-only access. Only admins and managers can change settings.
            </div>
          )}

          <Panel title="Hotel profile" subtitle="Shown on invoices and guest communication">
            <div style={{ display: "grid", gap: 16 }}>
              <Field id="h-name" label="Hotel name"><input id="h-name" className="form-input" value={hotel.name} disabled={readOnly} onChange={(e) => setH("name", e.target.value)} /></Field>
              <Field id="h-addr" label="Address"><input id="h-addr" className="form-input" value={hotel.address} disabled={readOnly} onChange={(e) => setH("address", e.target.value)} /></Field>
              <div style={grid2}>
                <Field id="h-city" label="City"><input id="h-city" className="form-input" value={hotel.city} disabled={readOnly} onChange={(e) => setH("city", e.target.value)} /></Field>
                <Field id="h-state" label="State"><input id="h-state" className="form-input" value={hotel.state} disabled={readOnly} onChange={(e) => setH("state", e.target.value)} /></Field>
                <Field id="h-phone" label="Phone"><input id="h-phone" type="tel" className="form-input" value={hotel.phone} disabled={readOnly} onChange={(e) => setH("phone", e.target.value)} /></Field>
                <Field id="h-email" label="Email"><input id="h-email" type="email" className="form-input" value={hotel.email} disabled={readOnly} onChange={(e) => setH("email", e.target.value)} /></Field>
              </div>
              <Field id="h-gstin" label="GSTIN" hint="15-character GST identification number, printed on invoices.">
                <input id="h-gstin" className="form-input mono" maxLength={15} value={hotel.gstin} disabled={readOnly} onChange={(e) => setH("gstin", e.target.value.toUpperCase())} />
              </Field>
            </div>
          </Panel>

          <Panel title="Stay and billing" subtitle="Default times, tax and document numbering">
            <div style={{ display: "grid", gap: 16 }}>
              <div style={grid2}>
                <Field id="h-cin" label="Check-in time"><input id="h-cin" type="time" className="form-input" value={hotel.check_in_time} disabled={readOnly} onChange={(e) => setH("check_in_time", e.target.value)} /></Field>
                <Field id="h-cout" label="Check-out time"><input id="h-cout" type="time" className="form-input" value={hotel.check_out_time} disabled={readOnly} onChange={(e) => setH("check_out_time", e.target.value)} /></Field>
                <Field id="h-cur" label="Currency">
                  <select id="h-cur" className="form-select" value={hotel.currency} disabled={readOnly} onChange={(e) => setH("currency", e.target.value)}>
                    {(CURRENCIES.includes(hotel.currency) ? CURRENCIES : [hotel.currency, ...CURRENCIES]).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </Field>
                <Field id="s-gst" label="GST rate (%)"><input id="s-gst" type="number" min={0} max={100} step="0.01" className="form-input mono" value={st.gst_rate} disabled={readOnly} onChange={(e) => setS("gst_rate", e.target.value)} /></Field>
                <Field id="s-inv" label="Invoice prefix" hint={`Example: ${st.invoice_prefix || "INV"}-0001`}><input id="s-inv" className="form-input mono" maxLength={10} value={st.invoice_prefix} disabled={readOnly} onChange={(e) => setS("invoice_prefix", e.target.value.toUpperCase())} /></Field>
                <Field id="s-bk" label="Booking prefix" hint={`Example: ${st.booking_prefix || "BK"}-0001`}><input id="s-bk" className="form-input mono" maxLength={10} value={st.booking_prefix} disabled={readOnly} onChange={(e) => setS("booking_prefix", e.target.value.toUpperCase())} /></Field>
              </div>
            </div>
          </Panel>

          <Panel title="Automation and integrations">
            <Toggle id="s-auto" label="Auto check-out" description="Check out in-house guests automatically at the time below." checked={st.auto_checkout_enabled} disabled={readOnly} onChange={(v) => setS("auto_checkout_enabled", v)} />
            {st.auto_checkout_enabled && (
              <div style={{ maxWidth: 220, margin: "4px 0 10px" }}>
                <Field id="s-autot" label="Auto check-out time"><input id="s-autot" type="time" className="form-input" value={st.auto_checkout_time} disabled={readOnly} onChange={(e) => setS("auto_checkout_time", e.target.value)} /></Field>
              </div>
            )}
            <div style={{ borderTop: "1px solid var(--border)" }} />
            <Toggle id="s-rzp" label="Razorpay payments" description="Accept online payments on the public booking site." checked={st.razorpay_enabled} disabled={readOnly} onChange={(v) => setS("razorpay_enabled", v)} />
            <div style={{ borderTop: "1px solid var(--border)" }} />
            <Toggle id="s-wa" label="WhatsApp notifications" description="Send booking confirmations to guests over WhatsApp." checked={st.whatsapp_enabled} disabled={readOnly} onChange={(v) => setS("whatsapp_enabled", v)} />
            {st.whatsapp_enabled && (
              <div style={{ margin: "4px 0 6px" }}>
                <Field id="s-wakey" label="WhatsApp API key" hint="Stored securely and never shown to guests.">
                  <input id="s-wakey" type="password" autoComplete="off" className="form-input mono" value={st.whatsapp_api_key} disabled={readOnly} onChange={(e) => setS("whatsapp_api_key", e.target.value)} />
                </Field>
              </div>
            )}
          </Panel>

          {profile?.role === "admin" && (
            <Panel title="Feature flags" subtitle="Turn optional modules on or off for this hotel"
              action={<Link href="/settings/feature-flags" className="btn btn-secondary btn-sm">Manage</Link>}>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>Control which features are visible to your team.</div>
            </Panel>
          )}
        </div>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => !saving && setConfirmOpen(false)}
        title="Save settings?"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setConfirmOpen(false)} disabled={saving}>Cancel</button>
            <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          </>
        }
      >
        <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6, margin: 0 }}>
          These changes apply to new invoices, bookings and your public booking site immediately.
        </p>
      </Modal>
    </PageShell>
  )
}
