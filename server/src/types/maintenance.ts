import type { PillTone } from "./housekeeping"

export type MaintStatus = "open" | "in_progress" | "resolved" | "closed"
export type MaintPriority = "low" | "medium" | "high" | "urgent"
export type MaintCategory = "general" | "plumbing" | "electrical" | "hvac" | "furniture" | "appliance" | "safety" | "other"

export interface MaintenanceRequest {
  id: string
  hotel_id: string
  room_id: string | null
  title: string
  description: string | null
  category: MaintCategory
  priority: MaintPriority
  status: MaintStatus
  blocks_room: boolean
  assigned_to: string | null
  reported_by: string | null
  cost: number | null
  resolved_at: string | null
  created_at: string
  updated_at: string
  room?: { room_number: string; floor: number | null } | null
  assignee?: { id: string; full_name: string } | null
}

export const MAINT_STATUSES: MaintStatus[] = ["open", "in_progress", "resolved", "closed"]
export const MAINT_PRIORITIES: MaintPriority[] = ["low", "medium", "high", "urgent"]
export const MAINT_CATEGORIES: MaintCategory[] = ["general", "plumbing", "electrical", "hvac", "furniture", "appliance", "safety", "other"]

export const MAINT_STATUS_LABEL: Record<MaintStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
}
export const MAINT_STATUS_TONE: Record<MaintStatus, PillTone> = {
  open: "amber",
  in_progress: "blue",
  resolved: "green",
  closed: "gray",
}
export const MAINT_PRIORITY_LABEL: Record<MaintPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
}
export const MAINT_PRIORITY_TONE: Record<MaintPriority, PillTone> = {
  low: "gray",
  medium: "blue",
  high: "amber",
  urgent: "red",
}
export const MAINT_CATEGORY_LABEL: Record<MaintCategory, string> = {
  general: "General",
  plumbing: "Plumbing",
  electrical: "Electrical",
  hvac: "HVAC",
  furniture: "Furniture",
  appliance: "Appliance",
  safety: "Safety",
  other: "Other",
}
export const MAINT_NEXT_STATUS: Partial<Record<MaintStatus, MaintStatus>> = {
  open: "in_progress",
  in_progress: "resolved",
  resolved: "closed",
}
