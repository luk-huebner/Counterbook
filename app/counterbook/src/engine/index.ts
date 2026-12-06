import { ageAt, fmt } from './dates.ts'
import { FACTS, applies, riskProfile, type Fact } from './facts.ts'
import { dueFor, m, type Ctx, type Shot } from './groups.ts'
import { adapt, permit } from './cantons.ts'
import { openPayment, payment } from './payment.ts'
import { plans } from './plan.ts'
import { EXTRAS, GROUPS, type Antigen, type Branch, type Due, type EntryDoubt, type ExtraId, type Facts, type GroupId, type GroupResult, type Msg, type Person, type Question, type Result, type Status } from './types.ts'

type Pick = Record<string, { date: string | null; antigens?: Antigen[]; label?: string }> // dose id → what to assume, date null = do not count

function context(p: Person, facts: Facts, pick: Pick): Ctx {
  const shots: Shot[] = []
  for (const d of p.doses) {
    if (d.excluded) continue
    const x = pick[d.id], date = x ? x.date : d.dates[0]
    if (!date || date < p.birth || date > p.visit) continue
    shots.push({ id: d.id, date, precision: d.precision, antigens: x?.antigens ?? d.antigens, label: x?.label ?? d.label, reported: !!d.reported })
  }
  return { birth: p.birth, age: ageAt(p.birth, p.visit), sex: p.sex, visit: p.visit, residence: p.residence, facts, risk: riskProfile(facts), shots, record: p.record, missing: p.missing ?? [] }
}

function one(g: GroupId, c: Ctx, p: Person): Pick3 {
  const due = adapt(g, dueFor(g, c), c, p.pharmacy), { permission, series } = permit(g, due, c, p.pharmacy)
  const pay = (d: Due) => payment(g, d, c, p.pharmacy)
  return { due: series ? { ...due, series: series.map(s => ({ ...s, pay: pay({ ...due, offLabel: s.offLabel }) })) } : due, permission, payment: pay(due) }
}
type Pick3 = Omit<GroupResult, 'group' | 'open' | 'blocking' | 'doubts'>

const needed = (s: Status) => s === 'booster' || s === 'catchup'
const signature = (r: Pick3) => [r.due.status, r.due.headline.k, r.due.doses, r.due.give?.k, r.due.series?.map(s => `${s.give.k}${s.gaps.length}`), needed(r.due.status) ? r.permission.verdict : '', needed(r.due.status) ? `${r.payment.now}${r.payment.later}` : ''].join('|')
const dueSignature = (d: Due) => [d.status, d.headline.k, d.doses].join('|')

/** Questions that are always asked aloud but never block an answer. */
const SAFETY = ['acute', 'allergy', 'bleeding']

export function analyse(p: Person): Result {
  const base = context(p, p.facts, {})
  const now = Object.fromEntries(GROUPS.map(g => [g, one(g, base, p)])) as Record<GroupId, Pick3>
  const extra = Object.fromEntries(EXTRAS.map(g => [g, dueFor(g, base)])) as Record<ExtraId, Due>

  // Which unanswered questions would change something?
  const open: Record<string, string[]> = {}, blocking: Record<string, string[]> = {}, questions: Question[] = []
  for (const f of FACTS) {
    if (p.facts[f.id] !== undefined || SAFETY.includes(f.id) || !applies(f, base.age, p.sex)) continue
    const changes = new Set<GroupId>(), extras = new Set<ExtraId>()
    for (const facts of replies(f, p.facts)) {
      const c = context(p, facts, {})
      for (const g of GROUPS) {
        const r = one(g, c, p)
        if (signature(r) === signature(now[g])) continue
        changes.add(g)
        if (now[g].due.status === 'none' && r.due.status !== 'none' && r.due.status !== 'ok') (blocking[g] ??= []).push(f.id)
      }
      for (const g of EXTRAS) {
        const d = dueFor(g, c)
        if (dueSignature(d) === dueSignature(extra[g])) continue
        extras.add(g)
        if (extra[g].status === 'none' && needed(d.status)) (blocking[g] ??= []).push(f.id)
      }
    }
    for (const g of [...changes, ...extras]) (open[g] ??= []).push(f.id)
    if (changes.size || extras.size) questions.push({ fact: f.id, changes: [...changes], extras: [...extras] })
  }
  questions.sort((a, b) => b.changes.length - a.changes.length)

  // Which uncertain entries would change something?
  const doubts: Record<string, EntryDoubt[]> = {}
  for (const d of p.doses) {
    if (d.excluded) continue
    const options: (Pick[string] & { text: Msg })[] = d.dates.map(date => ({ date, text: m('branch.date', { x: fmt(date) }) }))
    if (d.reported || !d.dates.length) options.push({ date: null, text: m('branch.skip') })
    if (d.reported && d.dates.length) options[0] = { date: d.dates[0], text: m('branch.count') }
    if (d.others?.length && d.dates.length) {
      if (options.length === 1) options[0] = { date: d.dates[0], text: m('branch.vaccine', { x: d.label }) }
      for (const o of d.others) options.push({ date: d.dates[0], antigens: o.antigens, label: o.label, text: m('branch.vaccine', { x: o.label }) })
    }
    if (options.length < 2) continue
    const runs = options.map(o => context(p, p.facts, { [d.id]: o }))
    for (const g of [...GROUPS, ...EXTRAS]) {
      const results = runs.map(c => dueFor(g, c))
      if (new Set(results.map(dueSignature)).size < 2) continue
      // one line per different outcome, named after the first reading that leads to it
      const branches: Branch[] = [], seen = new Set<string>()
      results.forEach((r, i) => { if (!seen.has(dueSignature(r))) { seen.add(dueSignature(r)); branches.push({ label: options[i].text, status: r.status, headline: r.headline }) } })
      ;(doubts[g] ??= []).push({ doseId: d.id, branches })
    }
  }

  const settle = <T extends { due: Due }>(g: GroupId | ExtraId, r: T): T => {
    if (doubts[g]?.length) return { ...r, due: { ...r.due, status: 'info', headline: m('head.entry') } }
    if (blocking[g]?.length) return { ...r, due: { ...r.due, status: 'info', headline: m('head.depends') } }
    return r
  }
  const uniq = (x?: string[]) => [...new Set(x ?? [])]
  const groups: GroupResult[] = GROUPS.map(g => {
    const r = { group: g, ...settle(g, now[g]), open: uniq(open[g]), blocking: uniq(blocking[g]), doubts: doubts[g] ?? [] }
    if (!r.blocking.length) return r
    // For adults RSV is insured in pregnancy only, whatever the other answers are.
    return g !== 'rsv' ? { ...r, payment: openPayment() } : r.blocking.includes('pregnancy') ? { ...r, payment: { ...r.payment, now: 'check', later: 'check' } } : r
  })
  const extras = EXTRAS.map(g => ({ group: g, ...settle(g, { due: extra[g] }), blocking: uniq(blocking[g]), doubts: doubts[g] ?? [] }))

  const stop: Msg[] = []
  if (base.age < 16) stop.push(m('stop.under16'))
  if (p.facts.acute === 'yes') stop.push(m('stop.acute'))
  if (p.facts.allergy === 'yes') stop.push(m('stop.allergy'))
  const ignored = p.doses.filter(d => !d.excluded && d.dates[0] && (d.dates[0] < p.birth || d.dates[0] > p.visit)).map(d => d.id)
  return { age: base.age, groups, extras, questions, ignored, ...(p.facts.acute === 'yes' ? { plans: [], elsewhere: plans(groups, p.visit).elsewhere } : plans(groups, p.visit)), stop }
}

/** The possible replies to a question, each as a full set of answers. */
function replies(f: Fact, facts: Facts): Facts[] {
  const list = f.options.map(o => ({ ...facts, [f.id]: o.id }))
  return f.id === 'ticks' ? [...list, { ...facts, ticks: 'no' }] : list
}

export * from './types.ts'
export { FACTS, FACT, applies } from './facts.ts'
export { CANTON, CONDITIONS } from './cantons.ts'
export { payOn, REFORM } from './payment.ts'
export { ANTIGENS, dateText, season } from './groups.ts'
