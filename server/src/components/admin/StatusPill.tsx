import type { ReactNode } from "react"

export type PillTone = "green" | "blue" | "amber" | "red" | "purple" | "gray"

export function StatusPill({ tone = "gray", children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={"pill pill-" + tone}>{children}</span>
}
