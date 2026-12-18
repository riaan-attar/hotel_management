import type { ReactNode } from "react"

interface EmptyStateProps {
  title: string
  description?: string
  icon?: ReactNode
  action?: ReactNode
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-state-icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>{icon}</div>}
      <div className="empty-state-title">{title}</div>
      {description && <div className="empty-state-sub">{description}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  )
}
