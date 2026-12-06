/** Puts everything that is due into as few or as early visits as the intervals allow. */
import { addMonths, daysBetween, max, type Iso } from './dates.ts'
import { payOn, REFORM } from './payment.ts'
import { m } from './groups.ts'
import type { Due, GroupId, GroupResult, Msg, Payment, Plan, PlanItem, Verdict, Visit } from './types.ts'

/** One injection. The later ones of a series point to the one before. */
interface Need { group: GroupId; dose: Msg; from: Iso; until?: Iso; verdict: Verdict; pay: Payment; seasonal: boolean; after?: { need: Need; months: number } }

/** Interval in months before dose 2, 3 … when a series starts or continues now. */
function gaps(g: GroupId, d: Due): number[] {
  if (g === 'zoster') return d.doses >= 2 ? [2] : []
  if (g === 'tbe') return d.doses === 3 ? [1, 5] : d.doses === 2 ? [5] : []
  if (g === 'dtp') return d.doses === 3 ? [2, 6] : d.doses === 2 ? [6] : []
  return []
}
const TOTAL: Partial<Record<GroupId, number>> = { zoster: 2, tbe: 3 }

export function needs(groups: GroupResult[], visit: Iso): Need[] {
  const out: Need[] = []
  for (const r of groups) {
    const d = r.due, total = TOTAL[r.group]
    if ((d.status !== 'booster' && d.status !== 'catchup') || !d.give || !d.doses) continue
    const chains = d.series ?? [{ give: d.give, from: d.from ?? visit, gaps: gaps(r.group, d), verdict: undefined, pay: undefined }]
    for (const s of chains) {
      let prev: Need = { group: r.group, dose: s.give, from: max(s.from, visit), until: d.until, verdict: s.verdict ?? r.permission.verdict, pay: s.pay ?? r.payment, seasonal: !!d.seasonal }
      out.push(prev)
      s.gaps.forEach((months, i) => {
        const x = d.giveNext ?? s.give, dose = total ? m('plan.nextDose', { n: total - d.doses + i + 2, x }) : m('plan.laterDose', { x })
        const next: Need = { ...prev, dose, from: addMonths(prev.from, months), seasonal: false, after: { need: prev, months } }
        out.push(next); prev = next
      })
    }
  }
  return out
}

/** After the last date the recommendation and the insurance no longer apply as they do today. */
const item = (n: Need, date: Iso): PlanItem => ({ group: n.group, dose: n.dose, from: n.from, verdict: n.verdict, pay: n.until && date > n.until ? 'check' : payOn(n.pay, date), seasonal: n.seasonal })

function schedule(list: Need[], earliest: (n: Need) => Iso, join: number): Visit[] {
  const when = new Map<Need, Iso>(), visits: Visit[] = []
  const start = (n: Need): Iso => max(earliest(n), n.after ? addMonths(when.get(n.after.need)!, n.after.months) : n.from)
  const queue = [...list]
  while (queue.length) {
    const ready = queue.filter(n => !n.after || when.has(n.after.need)).sort((a, b) => (start(a) < start(b) ? -1 : start(a) > start(b) ? 1 : 0))
    const n = ready[0], d = start(n)
    let v = visits.find(x => x.date >= d && daysBetween(d, x.date) <= join && !(n.until && x.date > n.until && d <= n.until))
    if (!v) { v = { date: d, items: [] }; visits.push(v) }
    v.items.push(item(n, v.date)); when.set(n, v.date); queue.splice(queue.indexOf(n), 1)
  }
  return visits.sort((a, b) => (a.date < b.date ? -1 : 1))
}

const finish = (id: Plan['id'], visits: Visit[]): Plan => {
  const count = (f: (i: PlanItem) => boolean) => visits.reduce((n, v) => n + v.items.filter(f).length, 0)
  return { id, visits, injections: count(() => true), selfPaid: count(i => i.pay !== 'covered' && i.pay !== 'check'), toCheck: count(i => i.pay === 'check') }
}

export function plans(groups: GroupResult[], visit: Iso): { plans: Plan[]; elsewhere: PlanItem[] } {
  const all = needs(groups, visit)
  const here = all.filter(n => n.verdict === 'yes' || n.verdict === 'check')
  const elsewhere = all.filter(n => !here.includes(n) && !n.after).map(n => item(n, n.from))
  if (!here.length) return { plans: [], elsewhere }
  const out = [finish('soon', schedule(here, n => n.from, 31))]
  const same = (a: Plan, b: Plan) => JSON.stringify(a.visits.map(v => [v.date, v.items.map(i => i.group)])) === JSON.stringify(b.visits.map(v => [v.date, v.items.map(i => i.group)]))
  const add = (p: Plan) => { if (!out.some(x => same(x, p))) out.push(p) }

  /** Would the whole series still end before its last date if it started on this day? */
  const fits = (n: Need, day: Iso): boolean => {
    if (!n.until) return true
    let end = day
    for (let x: Need | undefined = n; x; x = here.find(y => y.after?.need === x)) if (x !== n) end = addMonths(end, x.after!.months)
    return end <= n.until
  }
  // Fewest visits: wait up to six weeks if something else becomes possible by then. Flu, Covid-19 and RSV do not wait.
  const free = here.filter(n => !n.after && !n.seasonal), dates = free.filter(n => n.from > visit && daysBetween(visit, n.from) <= 42).map(n => n.from)
  if (dates.length) {
    const day = max(...dates), p = finish('few', schedule(here, n => (free.includes(n) && fits(n, day) ? max(n.from, day) : n.from), 31))
    if (p.visits.length < out[0].visits.length) add(p)
  }
  // Let the insurance pay: everything that can wait moves behind 1 January 2027.
  if (visit < REFORM) {
    const waits = (n: Need) => !n.seasonal && n.pay.now !== 'covered' && n.pay.later === 'covered' && (!!n.after || fits(n, max(n.from, REFORM)))
    if (here.some(waits)) add(finish('insured', schedule(here, n => (waits(n) ? max(n.from, REFORM) : n.from), 31)))
  }
  return { plans: out, elsewhere }
}
