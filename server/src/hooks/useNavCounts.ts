"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/contexts/AuthContext"
import { useSupabaseRealtime } from "@/hooks/useSupabaseRealtime"

export interface NavCounts {
  pendingBookings: number
  unreadNotifications: number
  openMaintenance: number
  pendingHousekeeping: number
}

const ZERO: NavCounts = {
  pendingBookings: 0,
  unreadNotifications: 0,
  openMaintenance: 0,
  pendingHousekeeping: 0,
}

export function useNavCounts(): NavCounts {
  const pathname = usePathname()
  const { profile, isLoading } = useAuth()
  const db = useMemo(() => createClient() as any, [])
  const [counts, setCounts] = useState<NavCounts>(ZERO)
  const profileId = profile?.id
  const alive = useRef(true)

  const refresh = useCallback(async () => {
    if (!profileId) return
    const count = async (build: () => any): Promise<number> => {
      try {
        const { count: c, error } = await build()
        return error ? 0 : c ?? 0
      } catch {
        return 0
      }
    }
    const head = { count: "exact", head: true } as const
    const [pendingBookings, unreadNotifications, openMaintenance, pendingHousekeeping] =
      await Promise.all([
        count(() => db.from("bookings").select("id", head).eq("status", "pending")),
        count(() =>
          db.from("notifications").select("id", head).eq("is_read", false)
            .or(`profile_id.eq.${profileId},profile_id.is.null`)
        ),
        count(() => db.from("maintenance_requests").select("id", head).in("status", ["open", "in_progress"])),
        count(() => db.from("housekeeping_tasks").select("id", head).in("status", ["pending", "in_progress"])),
      ])
    if (alive.current) {
      setCounts({ pendingBookings, unreadNotifications, openMaintenance, pendingHousekeeping })
    }
  }, [db, profileId])

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  useEffect(() => {
    if (isLoading) return
    refresh()
  }, [refresh, pathname, isLoading])

  useEffect(() => {
    if (isLoading || !profileId) return
    const id = setInterval(refresh, 60_000)
    return () => clearInterval(id)
  }, [refresh, isLoading, profileId])

  const enabled = !isLoading && !!profileId
  useSupabaseRealtime({ table: "bookings", onData: refresh, enabled })
  useSupabaseRealtime({ table: "notifications", onData: refresh, enabled })

  return counts
}
