"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { Modal } from "@/components/admin"
import { addDays, fetchSettings, friendlyBookingError, generateBookingNumber, hasOverlap, inr, nightsBetween, todayStr } from "./ops"

export interface RoomOption {
  id: string
  room_number: string
  floor: number | null
  status: string
  price_override: number | null
  room_type: { name: string; base_price: number } | null
}

export function roomRate(r: RoomOption): number {
  return Number(r.price_override ?? r.room_type?.base_price ?? 0)
}

interface Props {
  open: boolean
  onClose: () => void
  rooms: RoomOption[]
  defaultRoomId?: string
  defaultCheckIn?: string
  source?: string
  title?: string
  onCreated: () => void
}

interface GuestOpt { id: string; full_name: string; phone: string | null }

export function BookingFormModal({ open, onClose, rooms, defaultRoomId, defaultCheckIn, source = "direct", title = "New booking", onCreated }: Props) {
  const { profile } = useAuth()
  const db = createClient() as any
  const [guests, setGuests] = useState<GuestOpt[]>([])
  const [guestSearch, setGuestSearch] = useState("")
  const [guestId, setGuestId] = useState("")
  const [quick, setQuick] = useState(false)
  const [qName, setQName] = useState("")
  const [qPhone, setQPhone] = useState("")
  const [roomId, setRoomId] = useState("")
  const [checkIn, setCheckIn] = useState("")
  const [checkOut, setCheckOut] = useState("")
  const [adults, setAdults] = useState(1)
  const [children, setChildren] = useState(0)
  const [requests, setRequests] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const ci = defaultCheckIn || todayStr()
    setRoomId(defaultRoomId || "")
    setCheckIn(ci)
    setCheckOut(addDays(ci, 1))
    setGuestId(""); setGuestSearch(""); setQuick(false); setQName(""); setQPhone("")
    setAdults(1); setChildren(0); setRequests("")
    ;(async () => {
      const { data, error } = await db.from("guests").select("id, full_name, phone").order("full_name").limit(1000)
      if (error) { toast.error("Could not load guests: " + error.message); return }
      setGuests(data || [])
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultRoomId, defaultCheckIn])

  const room = rooms.find((r) => r.id === roomId)
  const rate = room ? roomRate(room) : 0
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0
  const filteredGuests = useMemo(() => {
    const q = guestSearch.trim().toLowerCase()
    const list = q ? guests.filter((g) => g.full_name.toLowerCase().includes(q) || (g.phone || "").includes(q)) : guests
    return list.slice(0, 50)
  }, [guests, guestSearch])

  async function submit() {
    if (!profile?.hotel_id) return
    if (!room) return toast.error("Select a room")
    if (nights < 1) return toast.error("Check-out must be after check-in")
    if (!quick && !guestId) return toast.error("Select a guest or add a new one")
    if (quick && (!qName.trim() || !qPhone.trim())) return toast.error("Enter the guest's name and phone number")
    setSaving(true)
    try {
      if (await hasOverlap(db, room.id, checkIn, checkOut)) {
        toast.error("Room is not available for these dates")
        return
      }
      let gid = guestId
      if (quick) {
        const { data, error } = await db
          .from("guests")
          .insert({ hotel_id: profile.hotel_id, full_name: qName.trim(), phone: qPhone.trim() })
          .select("id")
          .single()
        if (error) throw error
        gid = data.id
      }
      const s = await fetchSettings(db, profile.hotel_id)
      const { error } = await db.from("bookings").insert({
        hotel_id: profile.hotel_id,
        booking_number: generateBookingNumber(s.booking_prefix),
        guest_id: gid,
        room_id: room.id,
        check_in_date: checkIn,
        check_out_date: checkOut,
        num_adults: adults,
        num_children: children,
        status: "confirmed",
        source,
        room_rate: rate,
        total_nights: nights,
        special_requests: requests.trim() || null,
        created_by: profile.id,
      })
      if (error) throw error
      toast.success("Booking created")
      onCreated()
      onClose()
    } catch (e: any) {
      toast.error(friendlyBookingError(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn btn-primary" onClick={submit} disabled={saving}>{saving ? "Saving..." : "Create booking"}</button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        <div className="form-group">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label className="form-label" htmlFor="bf-guest">Guest</label>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuick((v) => !v)}>
              {quick ? "Pick existing guest" : "Quick add new guest"}
            </button>
          </div>
          {quick ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10 }}>
              <input className="form-input" placeholder="Full name" value={qName} onChange={(e) => setQName(e.target.value)} aria-label="Guest name" />
              <input className="form-input" placeholder="Phone" inputMode="tel" value={qPhone} onChange={(e) => setQPhone(e.target.value)} aria-label="Guest phone" />
            </div>
          ) : (
            <>
              <input id="bf-guest" className="form-input" placeholder="Search guests by name or phone" value={guestSearch} onChange={(e) => setGuestSearch(e.target.value)} />
              <select className="form-select" size={4} value={guestId} onChange={(e) => setGuestId(e.target.value)} aria-label="Select guest" style={{ padding: 6, minHeight: 112 }}>
                {filteredGuests.length === 0 && <option disabled>No guests found</option>}
                {filteredGuests.map((g) => (
                  <option key={g.id} value={g.id}>{g.full_name}{g.phone ? " - " + g.phone : ""}</option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="bf-room">Room</label>
          <select id="bf-room" className="form-select" value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">Select a room</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>{r.room_number} - {r.room_type?.name || "Room"} ({inr.format(roomRate(r))}/night)</option>
            ))}
          </select>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-in">Check-in</label>
            <input id="bf-in" type="date" className="form-input" value={checkIn} onChange={(e) => { setCheckIn(e.target.value); if (e.target.value >= checkOut) setCheckOut(addDays(e.target.value, 1)) }} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-out">Check-out</label>
            <input id="bf-out" type="date" className="form-input" min={checkIn ? addDays(checkIn, 1) : undefined} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-ad">Adults</label>
            <input id="bf-ad" type="number" min={1} className="form-input" value={adults} onChange={(e) => setAdults(Math.max(1, Number(e.target.value) || 1))} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="bf-ch">Children</label>
            <input id="bf-ch" type="number" min={0} className="form-input" value={children} onChange={(e) => setChildren(Math.max(0, Number(e.target.value) || 0))} />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="bf-req">Special requests</label>
          <textarea id="bf-req" className="form-textarea" style={{ minHeight: 56 }} value={requests} onChange={(e) => setRequests(e.target.value)} />
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 14px", borderRadius: 10, background: "var(--accent-glow, rgba(108,92,231,0.1))", border: "1px solid var(--border)" }}>
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            {nights > 0 ? nights : 0} night{nights === 1 ? "" : "s"} x {inr.format(rate)}
          </span>
          <span className="mono" style={{ fontWeight: 600, fontSize: 16 }}>{inr.format(Math.max(nights, 0) * rate)}</span>
        </div>
      </div>
    </Modal>
  )
}
