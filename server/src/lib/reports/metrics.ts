export const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })

export function localDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function parseLocal(s: string): Date {
  const [y, m, d] = s.split("-").map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseLocal(s)
  d.setDate(d.getDate() + n)
  return localDate(d)
}

/** Inclusive list of YYYY-MM-DD strings, capped at 400 days. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  let cur = from
  while (cur <= to && out.length < 400) { out.push(cur); cur = addDays(cur, 1) }
  return out
}

/** ISO timestamps bounding a local day [start, end). */
export function dayBounds(s: string): { start: string; end: string } {
  return { start: parseLocal(s).toISOString(), end: parseLocal(addDays(s, 1)).toISOString() }
}

/** Local YYYY-MM-DD for a timestamp string. */
export function tsToLocalDate(ts: string): string {
  return localDate(new Date(ts))
}

export const pct = (n: number) => `${(Number.isFinite(n) ? n : 0).toFixed(1)}%`
export const num = (v: unknown) => Number(v) || 0

/** A booking occupies the night of date D when check_in_date <= D < check_out_date. */
export function nightOf(b: { check_in_date: string; check_out_date: string }, d: string): boolean {
  return b.check_in_date <= d && d < b.check_out_date
}

export const OCCUPYING = ["checked_in", "checked_out"]
