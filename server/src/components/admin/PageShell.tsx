import type { ReactNode } from "react"

interface PageShellProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
}

export function PageShell({ title, subtitle, actions, children }: PageShellProps) {
  return (
    <div style={{ width: "100%", overflowX: "hidden" }}>
      <header className="ps-header">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="ps-title">{title}</h1>
          {subtitle && <div className="ps-sub">{subtitle}</div>}
        </div>
        {actions && <div className="ps-actions">{actions}</div>}
      </header>
      <main className="ps-content animate-fade-in">{children}</main>
    </div>
  )
}
