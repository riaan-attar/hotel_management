import type { ReactNode, CSSProperties } from "react"

interface PanelProps {
  title?: string
  subtitle?: string
  action?: ReactNode
  padded?: boolean
  style?: CSSProperties
  children: ReactNode
}

export function Panel({ title, subtitle, action, padded = true, style, children }: PanelProps) {
  return (
    <section className="panel" style={style}>
      {(title || action) && (
        <div className="panel-head">
          <div style={{ minWidth: 0 }}>
            {title && <div className="panel-title">{title}</div>}
            {subtitle && <div className="panel-sub">{subtitle}</div>}
          </div>
          {action && <div style={{ flexShrink: 0 }}>{action}</div>}
        </div>
      )}
      <div className={padded ? "panel-body" : undefined}>{children}</div>
    </section>
  )
}
