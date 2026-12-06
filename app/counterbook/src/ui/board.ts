/** The dashboard, worked out from the doses a screen knows and the rules. No score of its own. */
import { daysBetween, type Iso } from '../engine/dates.ts'
import { analyse, ANTIGENS, GROUPS, type Antigen, type GroupId, type Result } from '../engine/index.ts'
import { bucketOf } from './Results.tsx'
import { personFor } from './intake.ts'
import { dosesFor, type Diary } from './diary.ts'

/** ok: nothing more needed for now; later: the next dose has a date; due: recommended now; info: cannot be told yet. none: not recommended, shown only for doses already given. */
export type Shade = 'ok' | 'later' | 'due' | 'info'
export interface Lane {
  group: GroupId; shade: Shade | 'none'; past: Iso[]
  /** Doses only the customer reported, not confirmed: drawn hollow. */
  heard?: Iso[]
  next?: Iso; planned: boolean
  /** time gone from the last dose to the next, 0 to 1 */
  share?: number
}
export interface Board { lanes: Lane[]; extra: Lane[]; done: number; next?: { date: Iso; groups: GroupId[]; since: Iso; planned: boolean } }
/** One dose as a chart needs it. */
export interface Mark { group: GroupId; date: Iso; heard?: boolean }

/** The rules for the person on this phone, with the doses entered here. Nothing without age and canton. */
export function analyseOn(d: Diary, today: Iso): Result | undefined {
  if (d.age === undefined || !d.canton) return
  const p = personFor({ age: d.age, sex: d.sex, canton: d.canton, facts: d.facts ?? {} }, today)
  return analyse({ ...p, doses: dosesFor(d, p.birth) })
}

/** The group a written-down dose belongs to; combined vaccines count for tetanus, the first group that fits. */
export const groupOf = (antigens: Antigen[]): GroupId | undefined => GROUPS.find(g => antigens.some(a => ANTIGENS[g].includes(a)))

const part = (from: Iso, to: Iso, today: Iso) => (to <= from ? 1 : Math.min(1, Math.max(0, daysBetween(from, today) / daysBetween(from, to))))

/** One line per vaccine: the recommended ones, then the ones given although not recommended now. */
export function lanesFor(r: Result | undefined, doses: Mark[], visits: { date: Iso; groups: GroupId[] }[], today: Iso): Lane[] {
  const planned = (g: GroupId) => visits.filter(v => v.date > today && v.groups.includes(g)).map(v => v.date).sort()[0]
  const lanes: Lane[] = []
  for (const g of r?.groups ?? []) {
    const shade = bucketOf(g.due, today), mine = doses.filter(x => x.group === g.group && x.date <= today)
    const past = [...new Set(mine.map(x => x.date))].sort(), heard = [...new Set(mine.filter(x => x.heard).map(x => x.date))].sort()
    if (shade === 'none') { if (past.length) lanes.push({ group: g.group, shade, past, heard, planned: false }); continue }
    const ruled = (shade === 'ok' || shade === 'later') && g.due.from && g.due.from > today ? g.due.from : undefined
    const next = planned(g.group) ?? ruled, last = past.at(-1)
    lanes.push({ group: g.group, shade, past, heard, next, planned: !!planned(g.group), share: shade === 'due' ? 1 : last && next ? part(last, next, today) : undefined })
  }
  return lanes
}

export function board(d: Diary, r: Result | undefined, today: Iso): Board {
  const all = lanesFor(r, d.doses, d.visits, today), lanes = all.filter(l => l.shade !== 'none'), extra = all.filter(l => l.shade === 'none')
  const done = lanes.filter(l => l.shade === 'ok' || l.shade === 'later').length

  // the next date: a visit the pharmacy planned, otherwise the first date the rules give
  const visit = d.visits.filter(v => v.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1))[0]
  const first = lanes.filter(l => l.next).sort((a, b) => (a.next! < b.next! ? -1 : 1))[0]
  const date = visit?.date ?? first?.next
  if (!date) return { lanes, extra, done }
  const groups = visit ? [...new Set(visit.groups)] : lanes.filter(l => l.next === date).map(l => l.group)
  // the ring fills from the last dose of these vaccines, or from the day the page was started
  const since = d.doses.filter(x => groups.includes(x.group) && x.date <= today).map(x => x.date).sort().at(-1) ?? d.since
  return { lanes, extra, done, next: { date, groups, since: since < date ? since : today, planned: !!visit } }
}

export const shareOf = (n: NonNullable<Board['next']>, today: Iso) => part(n.since, n.date, today)

/** The doses on a phone as chart lines, without any rule: what was given and when, nothing about what is due. */
export const pastLanes = (doses: { group: GroupId; date: Iso }[], today: Iso): Lane[] =>
  GROUPS.filter(g => doses.some(x => x.group === g && x.date <= today))
    .map(g => ({ group: g, shade: 'none' as const, past: [...new Set(doses.filter(x => x.group === g && x.date <= today).map(x => x.date))].sort(), planned: false }))

// ---- the charts' numbers ----------------------------------------------------------------------------------
export const ORDER: Shade[] = ['ok', 'later', 'info', 'due']
/** How many vaccines stand at each state, in the order the bar shows them. */
export const tally = (lanes: Lane[]) => ORDER.map(shade => ({ shade, n: lanes.filter(l => l.shade === shade).length })).filter(x => x.n > 0)

/** What is still to do: now first, then by date, what cannot be told at the end. */
export function ahead(lanes: Lane[]): Lane[] {
  const rank = (l: Lane) => (l.shade === 'due' ? 0 : l.shade === 'info' ? 2 : 1)
  return lanes.filter(l => l.shade === 'due' || l.shade === 'info' || l.next).sort((a, b) => rank(a) - rank(b) || ((a.next ?? '') < (b.next ?? '') ? -1 : 1))
}

/** What was given: the most recent first. */
export const behind = (lanes: Lane[]) => lanes.filter(l => l.past.length).sort((a, b) => (a.past.at(-1)! > b.past.at(-1)! ? -1 : 1))

export interface Year { year: number; given: number; due: number; later: number }
/** Per calendar year: doses given, what is recommended now (this year), and the next date of every other vaccine. Four years back, three ahead. */
export function perYear(lanes: Lane[], today: Iso, back = 4, on = 3): { years: Year[]; before: number; after: number } {
  const now = Number(today.slice(0, 4)), years: Year[] = Array.from({ length: back + on + 1 }, (_, i) => ({ year: now - back + i, given: 0, due: 0, later: 0 }))
  let before = 0, after = 0
  const put = (y: number, k: 'given' | 'due' | 'later') => { const x = years.find(z => z.year === y); if (x) x[k]++; else if (y < now) before++; else after++ }
  for (const l of lanes) {
    for (const p of l.past) put(Number(p.slice(0, 4)), 'given')
    if (l.shade === 'due') put(now, 'due')
    else if (l.next && l.shade !== 'none') put(Number(l.next.slice(0, 4)), 'later')
  }
  return { years, before, after }
}
