export type HkStatus = "pending" | "in_progress" | "done" | "verified" | "cancelled"
export type HkPriority = "low" | "normal" | "high" | "urgent"
export type HkTaskType = "cleaning" | "turndown" | "deep_clean" | "inspection" | "laundry" | "other"
export type PillTone = "green" | "blue" | "amber" | "red" | "purple" | "gray"

export interface HousekeepingTask {
  id: string
  hotel_id: string
  room_id: string
  assigned_to: string | null
  task_type: HkTaskType
  status: HkStatus
  priority: HkPriority
  notes: string | null
  due_at: string | null
  started_at: string | null
  completed_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  room?: { room_number: string; floor: number | null; status: string; room_type?: { name: string } | null } | null
  assignee?: { id: string; full_name: string } | null
}

export const HK_STATUSES: HkStatus[] = ["pending", "in_progress", "done", "verified", "cancelled"]
export const HK_PRIORITIES: HkPriority[] = ["low", "normal", "high", "urgent"]
export const HK_TASK_TYPES: HkTaskType[] = ["cleaning", "turndown", "deep_clean", "inspection", "laundry", "other"]

export const HK_STATUS_LABEL: Record<HkStatus, string> = {
  pending: "Pending",
  in_progress: "In progress",
  done: "Done",
  verified: "Verified",
  cancelled: "Cancelled",
}
export const HK_STATUS_TONE: Record<HkStatus, PillTone> = {
  pending: "amber",
  in_progress: "blue",
  done: "purple",
  verified: "green",
  cancelled: "gray",
}
export const HK_PRIORITY_LABEL: Record<HkPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
}
export const HK_PRIORITY_TONE: Record<HkPriority, PillTone> = {
  low: "gray",
  normal: "blue",
  high: "amber",
  urgent: "red",
}
export const HK_TYPE_LABEL: Record<HkTaskType, string> = {
  cleaning: "Cleaning",
  turndown: "Turndown",
  deep_clean: "Deep clean",
  inspection: "Inspection",
  laundry: "Laundry",
  other: "Other",
}
export const ROOM_STATUS_LABEL: Record<string, string> = {
  available: "Available",
  occupied: "Occupied",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  blocked: "Blocked",
}
export const ROOM_STATUS_TONE: Record<string, PillTone> = {
  available: "green",
  occupied: "blue",
  cleaning: "amber",
  maintenance: "red",
  blocked: "gray",
}
