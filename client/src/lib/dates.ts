import { addDays, differenceInCalendarDays, format, isValid, parseISO, startOfToday } from "date-fns";

export const iso = (d: Date) => format(d, "yyyy-MM-dd");
export const parse = (s?: string | null) => {
  if (!s) return null;
  const d = parseISO(s);
  return isValid(d) ? d : null;
};
export const nightsBetween = (a: Date, b: Date) => differenceInCalendarDays(b, a);
export const today = () => startOfToday();
export const pretty = (s: string) => format(parseISO(s), "EEE, d MMM yyyy");
export { addDays };

/** True when every night in [a, b) is free. */
export function rangeFree(a: Date, b: Date, blocked: Set<string>) {
  for (let d = a; d < b; d = addDays(d, 1)) if (blocked.has(iso(d))) return false;
  return true;
}
