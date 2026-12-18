import type { ReactNode } from "react"

interface StatCardProps {
  label: string
  value: ReactNode
  icon?: ReactNode
  accent?: string
  delta?: number | null
  deltaLabel?: string
  sub?: string
}

export function StatCard({ label, value, icon, accent = "var(--accent)", delta, deltaLabel = "vs yesterday", sub }: StatCardProps) {
  const up = (delta ?? 0) >= 0
  return (
    <div className="kit-stat">
      <div className="kit-stat-bar" style={{ background: accent }} />
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div className="kit-stat-label">{label}</div>
          <div className="kit-stat-value">{value}</div>
          {delta !== null && delta !== undefined && (
            <div
              className="kit-delta"
              style={{
                color: up ? "var(--green)" : "var(--red)",
                background: up ? "var(--green-bg)" : "var(--red-bg)",
              }}
            >
              {up ? "▲" : "▼"} {Math.abs(delta)}%
              <span style={{ fontWeight: 500, opacity: 0.75 }}>{deltaLabel}</span>
            </div>
          )}
          {sub && <div className="kit-stat-sub">{sub}</div>}
        </div>
        {icon && (
          <div className="kit-stat-icon" style={{ color: accent, background: "rgba(255,255,255,0.05)" }}>
            {icon}
          </div>
        )}
      </div>
    </div>
  )
}
