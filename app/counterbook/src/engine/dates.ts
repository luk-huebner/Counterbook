/** Calendar arithmetic on plain ISO dates (YYYY-MM-DD). No time zones, no clock. */
export type Iso = string

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
export const iso = (y: number, m: number, d: number): Iso => `${pad(y, 4)}-${pad(m)}-${pad(d)}`
export const parts = (s: Iso): [number, number, number] => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)]
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
export const validDate = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m)

export function addMonths(s: Iso, n: number): Iso {
  const [y, m, d] = parts(s)
  const t = y * 12 + (m - 1) + n
  const yy = Math.floor(t / 12), mm = (t % 12) + 1
  return iso(yy, mm, Math.min(d, daysIn(yy, mm)))
}
export const addYears = (s: Iso, n: number) => addMonths(s, n * 12)
export function addDays(s: Iso, n: number): Iso {
  const [y, m, d] = parts(s)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}
export function daysBetween(a: Iso, b: Iso): number {
  const u = (s: Iso) => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d) }
  return Math.round((u(b) - u(a)) / 864e5)
}
/** Completed months from a to b. */
export function monthsBetween(a: Iso, b: Iso): number {
  const [y1, m1, d1] = parts(a), [y2, m2, d2] = parts(b)
  let n = (y2 - y1) * 12 + (m2 - m1)
  if (d2 < d1 && !(d2 === daysIn(y2, m2) && d1 > d2)) n--
  return n
}
/** Completed years from a to b, so a birthday counts from the day itself. */
export const ageAt = (birth: Iso, on: Iso) => Math.floor(monthsBetween(birth, on) / 12)
export const max = (...d: Iso[]) => d.reduce((a, b) => (a > b ? a : b))
export const min = (...d: Iso[]) => d.reduce((a, b) => (a < b ? a : b))
export const fmt = (s: Iso) => `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}`
