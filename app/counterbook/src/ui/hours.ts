/** The part of the OpenStreetMap opening-hours format that pharmacies use. Anything else is shown as written, never guessed. */
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const
const DAY = '(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)', SPAN = `${DAY}(?:\\s*-\\s*${DAY})?`, TIME = '\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}:\\d{2}'
const RULE = new RegExp(`(${SPAN}(?:\\s*,\\s*${SPAN})*)?\\s*:?\\s*(${TIME}(?:\\s*,\\s*${TIME})*|off|closed)`, 'g')

/** Minutes after midnight, Monday first. */
export type Week = [number, number][][]

function daysOf(text: string | undefined): number[] {
  if (!text) return [0, 1, 2, 3, 4, 5, 6]
  const out: number[] = []
  for (const part of text.split(',')) {
    const [a, b] = part.split('-').map(x => DAYS.indexOf(x.trim() as (typeof DAYS)[number]))
    if (a < 0) continue // public and school holidays
    if (b === undefined) out.push(a)
    else for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (d === b || b < 0) break }
  }
  return out
}
const minutes = (t: string) => { const [h, m] = t.trim().split(':').map(Number); return h * 60 + m }

export function parseHours(text: string): Week | undefined {
  const week: Week = DAYS.map(() => [])
  const s = text.trim().replace(/[–—]/g, '-')
  if (/^24\s*\/\s*7$/.test(s)) return DAYS.map(() => [[0, 1440]])
  if (s.replace(RULE, '').replace(/[\s,;]/g, '')) return
  let any = false
  for (const m of s.matchAll(RULE)) {
    const days = daysOf(m[1]), spans = /off|closed/.test(m[2]) ? [] : m[2].split(',').map(x => x.split('-').map(minutes) as [number, number])
    if (spans.some(([a, b]) => a > 1440 || b > 1440 || a === b)) return
    for (const d of days) {
      any = true
      // "Sa 08:30-12:00; Sa 14:00-17:00" means both, a second overlapping time replaces the first
      const add = spans.map(([a, b]) => [a, b < a ? 1440 : b] as [number, number]), clash = !add.length || add.some(([a, b]) => week[d].some(([x, y]) => a < y && x < b))
      week[d] = [...(clash ? [] : week[d]), ...add].sort((p, q) => p[0] - q[0])
    }
  }
  return any ? week : undefined
}

export interface Open { open: boolean; /** minutes */ at?: number; /** days from today */ in?: number }
/** Is it open at this moment, and until when or from when? */
export function openAt(week: Week, now: Date): Open {
  const day = (now.getDay() + 6) % 7, min = now.getHours() * 60 + now.getMinutes()
  const current = week[day].find(([a, b]) => min >= a && min < b)
  if (current) return { open: true, at: current[1] }
  for (let i = 0; i < 8; i++) {
    const next = week[(day + i) % 7].find(([a]) => i > 0 || a > min)
    if (next) return { open: false, at: next[0], in: i }
  }
  return { open: false }
}
export const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const weekday = (index: number, lang: string, style: 'short' | 'long' = 'short') => new Intl.DateTimeFormat(`${lang}-CH`, { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + index)))
