/** What is due: one function per vaccine group. No brands, no model, only the cited rules. */
import { addDays, addMonths, addYears, ageAt, daysBetween, fmt, iso, max, min, monthsBetween, parts, type Iso } from './dates.ts'
import type { RiskHit, RiskProfile, Risk } from './facts.ts'
import type { Antigen, Canton, Cite, Conflict, Due, ExtraId, Facts, GroupId, Msg, Section, Series, Status, Step } from './types.ts'
import type { MsgKey } from '../i18n/engine.ts'

/** One vaccination with the date that is being assumed for this run. */
export interface Shot { id: string; date: Iso; precision: 'day' | 'month' | 'year' | 'range'; antigens: Antigen[]; label: string; reported: boolean }

export interface Ctx {
  birth: Iso
  age: number
  sex?: 'f' | 'm'
  visit: Iso
  residence?: Canton
  facts: Facts
  risk: RiskProfile
  shots: Shot[]
  record: 'booklet' | 'none'
  missing: Section[]
}

export const m = (k: MsgKey, p?: Msg['p']): Msg => (p ? { k, p } : { k })
const step = (k: MsgKey, value: Msg | string | number): Step => ({ label: m(k), value: typeof value === 'object' ? value : m('raw', { x: value }) })
const on = (c: Ctx, f: string) => { const v = c.facts[f]; return v && v !== 'no' ? v : undefined }

const entries = (c: Ctx, a: Antigen[]) => c.shots.filter(s => s.antigens.some(x => a.includes(x))).sort((x, y) => (x.date < y.date ? -1 : 1))
/** Days below which two exact dates are one dose entered twice, or a dose given too early to count. */
const CLOSE: Partial<Record<Antigen, number>> = { M: 28, Mu: 28, R: 28, VZV: 28, ZOS: 28, TBE: 14 }
const given = (c: Ctx, ...a: Antigen[]) => {
  const out: Shot[] = []
  for (const s of entries(c, a)) {
    const p = out.at(-1)
    if (!p || p.precision !== 'day' || s.precision !== 'day' || daysBetween(p.date, s.date) >= (CLOSE[a[0]] ?? 21)) out.push(s)
  }
  return out
}
/** Days below which two exact dates of this antigen are one dose, as counted above. */
export const closeDays = (a: Antigen) => CLOSE[a] ?? 21
export const dateText = (s: Pick<Shot, 'date' | 'precision'>) =>
  s.precision === 'day' ? fmt(s.date) : s.precision === 'month' ? `${s.date.slice(5, 7)}.${s.date.slice(0, 4)}` : s.precision === 'year' ? s.date.slice(0, 4) : `~${s.date.slice(0, 4)}`
const cite = (id: Exclude<Cite, { canton: Canton }>['id'], line?: string): Cite => (line ? { id, line } : { id })
const SECTION: Record<string, Section> = { flu: 'flu', covid: 'flu', rsv: 'other', zoster: 'other', pneumo: 'other', dtp: 'dtp', tbe: 'tbe', mening: 'other', mmr: 'mmr', hpv: 'other', hepb: 'other', varicella: 'mmr' }

function make(status: Status, headline: Msg, x: Partial<Due> = {}): Due {
  return { status, headline, doses: 0, why: [], calc: [], cites: [], conflicts: [], notes: [], ...x }
}
const label = (f: string, o: string) => m(`fact.${f}.${o}` as MsgKey)
const riskWhy = (hits: RiskHit[]): Msg[] => {
  const seen = new Set<string>()
  return hits.filter(h => { const k = `${h.fact} ${h.and?.fact}`; return !seen.has(k) && seen.add(k) })
    .map(h => (h.and ? m('why.risk2', { x: label(h.fact, h.option), y: label(h.and.fact, h.and.option) }) : m('why.risk', { x: label(h.fact, h.option) })))
}
const riskCites = (hits: RiskHit[]): Cite[] => hits.map(h => h.cite)
const hits = (c: Ctx, r: Risk) => c.risk.hits[r] ?? []
const maybes = (c: Ctx, r: Risk) => c.risk.maybe[r] ?? []
/** The document leaves it open for this person: say so and show the sentence. */
const unclear = (hs: RiskHit[], x: Partial<Due> = {}): Due =>
  make('info', m('head.stage'), {
    ...x, open: true, cites: [...riskCites(hs), ...(x.cites ?? [])],
    why: [...new Map(hs.map(h => [h.fact, m(h.fact === 'drugs' ? 'why.maybeStrength' : 'why.maybe', { x: label(h.fact, h.option) })])).values()],
  })

/** 1 October to 31 March: the cold season the recommendations mean by autumn and winter. */
export function season(visit: Iso) {
  const [y, mo] = parts(visit)
  const start = mo >= 4 ? y : y - 1
  return { inside: mo >= 10 || mo <= 3, from: iso(start, 9, 1), start: iso(start, 10, 15), end: iso(start + 1, 3, 31), name: `${start}/${String(start + 1).slice(2)}`, next: iso(mo >= 4 && mo < 10 ? y : start + 1, 10, 15) }
}
const pregnantAgain = (c: Ctx) => { const v = on(c, 'pregnancy'); return v === 'w13' || v === 'w32' || v === 'w37' }
/** Was this dose given in the current pregnancy, from week 13 on? Today's week says how long ago that was. */
function sinceWeek13(c: Ctx, date: Iso): 'yes' | 'maybe' | 'no' {
  const ago = daysBetween(date, c.visit), w = on(c, 'pregnancy')
  const [sure, possible] = w === 'w13' ? [-1, 139] : w === 'w32' ? [133, 168] : [161, 210]
  return ago <= sure ? 'yes' : ago <= possible ? 'maybe' : 'no'
}

// ------------------------------------------------------------------------------------------------
export function flu(c: Ctx): Due {
  const s = season(c.visit), last = given(c, 'FLU', 'FLUhd').at(-1)
  const risk = hits(c, 'flu'), wide = hits(c, 'fluWide'), preg = on(c, 'pregnancy'), post = on(c, 'postpartum'), home = on(c, 'home') === 'nursing'
  const high = c.age >= 75 || (c.age >= 65 && (risk.length > 0 || wide.length > 0 || home))
  const why: Msg[] = [], cites: Cite[] = [], notes: Msg[] = []
  let basis: Due['basis']
  if (c.age >= 65) { basis = 'age'; why.push(m('why.age', { x: 65 })); cites.push(cite('flu65'), cite('fluPay65')) }
  if (preg || post) { basis ??= 'pregnancy'; why.push(m(preg ? 'why.pregnant' : 'why.postpartum')); cites.push(cite('fluPregnant')) }
  if (home) { basis ??= 'risk'; why.push(m('why.home')); cites.push(cite('fluHome')) }
  if (risk.length) { basis ??= 'risk'; why.push(...riskWhy(risk)); cites.push(cite('fluRisk'), ...riskCites(risk)) }
  if (!basis && wide.length) { basis = 'risk'; why.push(...riskWhy(wide)); cites.push(cite('fluRisk'), ...riskCites(wide)); notes.push(m('note.fluMetabolic')) }
  if (!basis) {
    const contact = on(c, 'contact')
    if (on(c, 'baby')) { why.push(m('why.baby')); cites.push(cite('fluContacts', 'Säuglingen unter 6 Monaten')) }
    if (contact === 'risk') { why.push(m('why.contact')); cites.push(cite('fluContacts', 'Personen der vorgenannten Kategorien')) }
    if (contact === 'work') { why.push(m('why.work')); cites.push(cite('fluContact')) }
    if (contact === 'birds') { why.push(m('why.birds')); cites.push(cite('fluPoultry')) }
    if (why.length) basis = 'contact'
  }
  if (high) { why.push(m(c.age >= 75 ? 'why.high75' : 'why.high65')); cites.push(cite('fluHigh')) }
  cites.push(cite('fluTime'))
  const want = high ? ['flu-high', 'flu'] : ['flu']
  const give = m(high ? 'give.fluHigh' : 'give.flu')
  const calc = [step('calc.season', s.name), step('calc.last', last ? dateText(last) : m('calc.none'))]
  const base = { why, cites, calc, notes, basis, seasonal: true, want, give }
  if (last && last.date >= s.from) return make('ok', m('head.seasonDone', { x: s.name, date: dateText(last) }), { ...base, from: s.next, give: undefined })
  if (!basis) return make('none', m('head.onRequest'), { ...base, basis: 'optional', why: [m('why.fluAnyone')], cites: [cite('fluAnyone')], doses: 0 })
  if (!s.inside) return make('ok', m('head.seasonLater', { date: fmt(s.next) }), { ...base, from: s.next, doses: 1 })
  return make('booster', c.visit < s.start ? m('head.fromDate', { date: fmt(s.start) }) : m('head.season', { x: s.name }), { ...base, from: s.start, doses: 1 })
}

// ------------------------------------------------------------------------------------------------
export function covid(c: Ctx): Due {
  const s = season(c.visit), last = given(c, 'COV').at(-1), risk = hits(c, 'covid'), preg = pregnantAgain(c)
  const yearly = c.age >= 65 || risk.length > 0, done = !!last && last.date >= s.from
  const why: Msg[] = [], cites: Cite[] = [], notes: Msg[] = []
  let basis: Due['basis']
  if (c.age >= 65) { basis = 'age'; why.push(m('why.age', { x: 65 })); cites.push(cite('covid65'), cite('covidPay65')) }
  if (preg) { basis ??= 'pregnancy'; why.push(m('why.pregnant13')); cites.push(cite('covidWho'), cite('covidPayPregnant')) }
  if (risk.length) { basis ??= 'risk'; why.push(...riskWhy(risk)); cites.push(...riskCites(risk), cite('covidPayRisk')) }
  if (c.facts.transplant === 'stem') { notes.push(m('note.moreDoses')); cites.push(cite('covidStem')) }
  cites.push(cite('covidGap'))
  const earliest = last ? addMonths(last.date, 6) : undefined, free = !earliest || earliest <= c.visit
  const calc = [step('calc.season', s.name), step('calc.last', last ? dateText(last) : m('calc.none'))]
  if (earliest) calc.push(step('calc.plus6', fmt(earliest)))
  const base = { why, cites, calc, notes, basis, seasonal: true, want: ['covid'], give: m('give.covid') }
  // "In every pregnancy" on one page, "in autumn and winter" on another: both are shown.
  const every = () => make('info', m('head.sources'), { ...base, doses: 1, conflicts: [{ text: m('conflict.covidPregnant'), a: cite('covidEach', 'gegen Covid-19 (2. oder 3. Trimester)'), b: cite('covidAutumn') }] })

  if (preg && last && sinceWeek13(c, last.date) === 'yes') return make('ok', m('head.pregnancyDone', { date: dateText(last) }), { ...base, from: max(s.next, earliest!), give: undefined })
  if (done && preg && !yearly && free && sinceWeek13(c, last.date) === 'no') return every()
  if (done) return make('ok', m('head.seasonDone', { x: s.name, date: dateText(last) }), { ...base, from: max(s.next, earliest!), give: undefined })
  if (!basis) {
    const table = hits(c, 'covidTable'), open = maybes(c, 'covid')
    if (table.length) return make('info', m('head.sources'), { ...base, basis: 'risk', open: true, doses: 1, why: riskWhy(table), cites: [...riskCites(table), ...cites],
      conflicts: [{ text: m('conflict.covidTable'), a: table[0].cite, b: cite('covidRisk', 'Langzeit-Einnahme von Glukokortikoiden (Prednisolon-Äquivalent > 20 mg / Tag)') }] })
    if (open.length) return unclear(open, { ...base, basis: 'risk' })
    const wait = on(c, 'pregnancy') === 'w12'
    return make('none', m(wait ? 'head.covid13' : 'head.notRecommended'), { ...base, why: [m(wait ? 'why.covid13' : 'why.covidNone')], cites: [cite('covid65'), cite(wait ? 'covidWho' : 'covidRisk')] })
  }
  if (on(c, 'covidRecent')) return make('info', m('head.covidRecent'), { ...base, why: [...why, m('why.covidRecent')], doses: 1 })
  if (!s.inside) return preg && free ? every() : make('ok', m('head.seasonLater', { date: fmt(max(s.next, earliest ?? s.next)) }), { ...base, from: max(s.next, earliest ?? s.next), doses: 1 })
  const from = max(s.start, earliest ?? s.start)
  return make('booster', from > c.visit ? m('head.fromDate', { date: fmt(from) }) : m('head.season', { x: s.name }), { ...base, from, doses: 1 })
}

// ------------------------------------------------------------------------------------------------
export function rsv(c: Ctx): Due {
  const last = given(c, 'RSV').at(-1), s = season(c.visit), preg = on(c, 'pregnancy')
  const calc = [step('calc.age', c.age), step('calc.doses', last ? 1 : 0)]
  if (last) {
    const ago = daysBetween(last.date, c.visit)
    if (preg && !(preg === 'w32' && ago <= 35) && !(preg === 'w37' && ago <= 70))
      return make('ok', m('head.rsvEarlier'), { calc, why: [m('why.rsvEarlier', { date: dateText(last) })], cites: [cite('rsvPregnantOnce'), cite('rsvAntibody')] })
    return make('ok', m('head.once', { date: dateText(last) }), { calc, why: [m('why.rsvOnce')], cites: [cite('rsvOnce')] })
  }
  const base = { calc, doses: 1, seasonal: true, want: ['rsv'], give: m('give.rsv'), from: s.start }
  const timing = [cite('rsvTime'), cite('rsvTogether'), cite('rsvNeutral'), cite('rsvPay')]
  if (preg) {
    const cites = [cite('rsvPregnant'), cite('rsvPregnantOnce'), cite('rsvPay')], none = (k: MsgKey, why: MsgKey, more: Cite[] = []) => make('none', m(k), { calc, why: [m(why)], cites: [...more, ...cites] })
    if (c.age < 18) return none('head.rsv18', 'why.rsvChild', [cite('rsvPregnantAge')])
    if (preg === 'w37') return none('head.notRecommended', 'why.rsvPregnantLate')
    if (preg !== 'w32') return none('head.rsvWait', 'why.rsvPregnant')
    // Weeks 32+0 to 36+0 today mean a due date 28 to 56 days ahead.
    const cold = (d: Iso) => { const mo = parts(d)[1]; return mo >= 10 || mo <= 3 }
    const a = cold(addDays(c.visit, 28)), b = cold(addDays(c.visit, 56))
    if (!a && !b) return none('head.rsvSeason', 'why.rsvPregnant')
    return make(a && b ? 'catchup' : 'info', m(a && b ? 'head.now' : 'head.dueDate'), { ...base, basis: 'pregnancy', open: !(a && b), why: [m('why.rsvPregnant')], notes: [m('note.rsvEqual')], cites: [...cites, cite('rsvEqual')], want: ['rsv-pregnancy'], give: m('give.rsvPregnant'), first: true, from: c.visit })
  }
  if (c.age >= 75) return make('catchup', m('head.once1'), { ...base, basis: 'age', why: [m('why.age', { x: 75 })], cites: [cite('rsv75'), ...timing], first: true })
  const high = hits(c, 'rsv65'), very = hits(c, 'rsv18')
  const why65 = riskWhy(high), cites65 = riskCites(high)
  if (on(c, 'home')) { why65.push(m('why.home')); cites65.push(cite('rsvRisk9', 'Gebrechliche Personen und Personen, die in Pflegeheimen oder anderen Langzeit-Pflegeeinrichtungen leben')) }
  if (c.age >= 65 && cites65.length) return make('catchup', m('head.once1'), { ...base, basis: 'risk', why: [m('why.rsv65'), ...why65], cites: [cite('rsv65'), ...cites65, ...timing], first: true })
  if (c.age >= 18 && c.age < 65 && very.length) return make('catchup', m('head.once1'), { ...base, basis: 'risk', why: [m('why.rsv18'), ...riskWhy(very)], cites: [cite('rsv18'), ...riskCites(very), ...timing], first: true })
  const open = maybes(c, c.age >= 65 ? 'rsv65' : 'rsv18')
  if (c.age >= 18 && open.length) return unclear(open, { ...base, basis: 'risk', first: true })
  const b65 = addYears(c.birth, 65)
  if (c.age >= 18 && c.age < 65 && cites65.length) return make('none', m('head.fromAge', { x: 65, date: fmt(b65) }), { calc, from: b65, why: [...why65, m('why.rsvNone')], cites: [cite('rsv65'), ...cites65, cite('rsv18')],
    conflicts: c.age >= 60 ? [{ text: m('conflict.rsv60'), a: cite('rsv65'), b: cite('rsvPlan60') }] : [] })
  return make('none', m('head.notRecommended'), { calc, from: addYears(c.birth, 75), why: [m('why.rsvNone')], cites: [cite('rsv75'), cite('rsv65'), cite('rsv18')] })
}

// ------------------------------------------------------------------------------------------------
export function zoster(c: Ctx): Due {
  const shots = given(c, 'ZOS'), live = given(c, 'ZOSlive').at(-1), active = on(c, 'zosterNow')
  const z50 = hits(c, 'z50'), table = hits(c, 'z50Table'), z18 = hits(c, 'z18'), severe = c.age >= 18 && z18.length > 0
  const weak = z50.length ? z50 : table, eligible = c.age >= 65 || (c.age >= 50 && weak.length > 0) || severe
  const why: Msg[] = [], cites: Cite[] = [], notes: Msg[] = [], conflicts: Conflict[] = []
  let basis: Due['basis']
  if (c.age >= 65) { basis = 'age'; why.push(m('why.age', { x: 65 })); cites.push(cite('zoster65'), cite('zosterPay')) }
  else if (severe) { basis = 'risk'; why.push(...riskWhy(z18)); cites.push(cite('zoster18'), ...riskCites(z18), cite('zosterPay18')) }
  else if (eligible) {
    basis = 'risk'; why.push(...riskWhy(weak)); cites.push(cite('zoster50'), ...riskCites(weak), cite('zosterPay50'))
    if (!z50.length) conflicts.push({ text: m('conflict.zosterTable'), a: table[0].cite, b: cite('zoster50', 'ungenügend eingestelltem Diabetes mellitus Typ 1') })
  }
  const calc = [step('calc.age', c.age), step('calc.doses', shots.length), step('calc.last', shots.length ? dateText(shots.at(-1)!) : m('calc.none'))]
  cites.push(cite('zosterDoses'))
  if (shots.length < 2 && eligible) {
    if (severe) { notes.push(m('note.zosterFast')); cites.push(cite('zosterFast')) }
    if (!shots.length && on(c, 'cancer') === 'solid') { notes.push(m('note.beforeChemo')); cites.push(cite('zosterChemo')) }
    if (!shots.length && (c.facts.drugs === 'planned' || c.facts.transplant === 'waiting')) { notes.push(m('note.beforeDrugs')); cites.push(cite('zosterBefore')) }
  }
  const base = { why, cites, calc, basis, notes, conflicts, want: ['zoster'], give: m('give.zoster') }
  if (shots.length >= 2) return make('ok', m('head.complete2'), { ...base, notes: [], conflicts: [], give: undefined, why: [m('why.zosterDone')], cites: [cite('zosterDoses')] })
  if (active && (eligible || shots.length)) return make('info', m('head.zosterActive'), { ...base, basis: basis ?? 'optional', doses: 2 - shots.length, first: !shots.length, cites: [cite(shots.length ? 'zosterActive2' : 'zosterActive'), ...cites] })
  if (shots.length === 1) {
    const from = addMonths(shots[0].date, 2)
    calc.push(step('calc.plus2', fmt(from)))
    return make('catchup', m(from > c.visit ? 'head.dose2From' : 'head.dose2Since', { date: fmt(from) }), { ...base, basis: basis ?? 'optional', from, doses: 1, why: [m('why.zosterSecond'), ...why], cites: [...cites, cite('noRestart')] })
  }
  if (!eligible) {
    const open = c.age >= 50 ? maybes(c, 'z50') : c.age >= 18 ? maybes(c, 'z18') : []
    if (open.length) return unclear(open, { ...base, basis: 'risk', first: true, doses: 2 })
    const young = c.age < 18 ? [...z18, ...maybes(c, 'z18')] : []
    if (young.length) return make('none', m('head.fromAge', { x: 18, date: fmt(addYears(c.birth, 18)) }), { calc, from: addYears(c.birth, 18), why: [...riskWhy(young), m('why.zosterNone')], cites: [cite('zoster18'), ...riskCites(young)] })
    if (weak.length) return make('none', m('head.fromAge', { x: 50, date: fmt(addYears(c.birth, 50)) }), { calc, from: addYears(c.birth, 50), why: [...riskWhy(weak), m('why.zosterNone')], cites: [cite('zoster50'), ...riskCites(weak), cite('zoster18')] })
    return make('none', m('head.zosterNot'), { calc, from: addYears(c.birth, 65), why: [m('why.zosterNone')], cites: [cite('zoster65'), cite('zoster50'), cite('zoster18')] })
  }
  const after = live ? addMonths(live.date, 2) : undefined
  if (live) { cites.push(cite('zosterLive')); why.push(m('why.zosterLive')) }
  if (after && after > c.visit) return make('catchup', m('head.fromDate', { date: fmt(after) }), { ...base, from: after, doses: 2, first: true })
  return make('catchup', m('head.start2'), { ...base, from: max(addYears(c.birth, severe ? 18 : basis === 'age' ? 65 : 50), iso(2022, 1, 1)), doses: 2, first: true, notes: [m('note.second', { x: 2 }), ...notes] })
}

// ------------------------------------------------------------------------------------------------
export function pneumo(c: Ctx): Due {
  const pcv = given(c, 'PCV', 'PCV7', 'PCV10', 'PCV13', 'PCV15', 'PCV20', 'PCV21'), ppv = given(c, 'PPV23').at(-1)
  const risk = c.age >= 16 ? hits(c, 'pneumo') : [], older = c.age >= 65, young = c.age < 18
  const wide = pcv.filter(s => s.antigens.includes('PCV20') || s.antigens.includes('PCV21')).at(-1), last = wide ?? pcv.at(-1)
  const type = last?.antigens.find(a => a.startsWith('PCV'))
  const why: Msg[] = [], cites: Cite[] = []
  let basis: Due['basis']
  if (older) { basis = 'age'; why.push(m('why.age', { x: 65 })); cites.push(cite('pneumoWho'), cite('pneumoPay65')) }
  else if (risk.length) { basis = 'risk'; why.push(...riskWhy(risk)); cites.push(cite('pneumoRisk'), ...riskCites(risk), ...(young ? [cite('pneumoTeen'), cite('pneumoPayAges')] : [cite('pneumo1864'), cite('pneumoPayRisk')])) }
  const calc = [step('calc.age', c.age), step('calc.last', last ? m('raw', { x: `${dateText(last)} (${last.label})` }) : m('calc.none'))]
  if (ppv) calc.push(step('calc.ppv', dateText(ppv)))
  const base = { why, cites, calc, basis, offLabel: young, want: [older ? 'pneumo' : young ? 'pneumo-teen' : 'pneumo-adult'], give: m(older ? 'give.pneumo' : young ? 'give.pneumoTeen' : 'give.pneumo1864') }

  // Transplants and severe HIV infection need several doses, on a schedule a doctor sets.
  const several = basis && (on(c, 'transplant') || c.facts.hiv === 'low'), more = several ? [m('note.moreDoses')] : []
  if (several && older) cites.push(...riskCites(risk))
  if (several && last) return make('info', m('head.pneumoSeveral'), { ...base, doses: 1, why: [...riskWhy(risk), m('why.pneumoSeveral', { date: dateText(last) })], notes: more })
  if (wide) return make('ok', m('head.once', { date: dateText(wide) }), { ...base, offLabel: false, give: undefined, why: [m('why.pneumoDone')], cites: [cite(!older ? 'pneumoRiskList' : ageAt(c.birth, wide.date) >= 65 ? 'pneumoDone' : 'pneumoNotYet')] })
  if (!basis) {
    const pay = hits(c, 'pneumoPay'), open = maybes(c, 'pneumo')
    if (pay.length) return make('info', m('head.sources'), { ...base, offLabel: false, basis: 'risk', open: true, why: riskWhy(pay), cites: riskCites(pay), doses: 1,
      conflicts: [{ text: m('conflict.kidney'), a: cite('pneumoRiskList', 'Niereninsuffizienz ab Stadium 4 (GFR < 30 ml / min)'), b: cite('pneumoPayRisk', 'Niereninsuffizienz ab Stadium 3 (GFR < 60 ml/min)') }] })
    if (open.length && c.age >= 16) return unclear(open, { ...base, basis: 'risk', first: !last })
    return make('none', m('head.notRecommended'), { calc, from: addYears(c.birth, 65), why: [m('why.pneumoNone')], cites: [cite('pneumoWho'), cite('pneumoRisk')] })
  }
  if (young && type === 'PCV15') return make('ok', m('head.once', { date: dateText(last!) }), { ...base, offLabel: false, give: undefined, why: [m('why.pneumoDone')], cites: [cite('pneumoTeen')] })
  if (type === 'PCV') return make('info', m('head.pneumoWhich'), { ...base, doses: 1, why: [m('why.pneumoType', { x: last!.label }), ...why], cites: [...cites, cite('pneumoAfter13'), cite('pneumoAfter15')] })
  const list = older || young ? [] : [m('note.pneumoAdult')]
  if (type) {
    // One dose on top for the additional serotypes, a year later; half a year if the immune system is about to be weakened.
    const soon = c.facts.drugs === 'planned', from = addMonths(last!.date, soon ? 6 : 12)
    calc.push(step(soon ? 'calc.plus6' : 'calc.plus12', fmt(from)))
    const after15 = type === 'PCV15', paid = last!.date >= iso(2023, 1, 1) && last!.date <= iso(2025, 12, 31)
    cites.unshift(cite(after15 ? 'pneumoAfter15' : type === 'PCV13' ? (older ? 'pneumoAfter13' : young ? 'pneumoTeen' : 'pneumoAdult') : 'pneumoNotYet'))
    if (soon) cites.push(cite('pneumoSix'))
    if (older) cites.push(cite('pneumoPayExtra'))
    return make('catchup', m(from > c.visit ? 'head.fromDate' : 'head.one', { date: fmt(from) }), { ...base, from, doses: 1, why: [m('why.pneumoMore', { x: type }), ...why],
      ...(after15 ? { give: m('give.pneumo21'), want: ['pneumo-21'] } : {}), notes: [...(older && !paid ? [m('note.pneumoExtra')] : []), ...(after15 ? [m('note.pneumoTrade')] : list)] })
  }
  if (ppv) {
    const from = addMonths(ppv.date, 12)
    calc.push(step('calc.plus12', fmt(from)))
    return make('catchup', m(from > c.visit ? 'head.fromDate' : 'head.one', { date: fmt(from) }), { ...base, from, doses: 1, first: true, why: [m('why.pneumo23'), ...why], cites: [cite('pneumoAfter23'), ...cites], notes: [...more, ...list] })
  }
  return make('catchup', m('head.one'), { ...base, from: older ? addYears(c.birth, 65) : c.visit, doses: 1, first: true, cites: older ? [cite('pneumo65'), ...cites] : cites, notes: [...more, ...list] })
}

// ------------------------------------------------------------------------------------------------
export function tbe(c: Ctx): Due {
  const shots = given(c, 'TBE'), n = shots.length, last = shots.at(-1), t = c.facts.ticks
  const calc = [step('calc.doses', n), step('calc.last', last ? dateText(last) : m('calc.none'))]
  const base = { calc, basis: 'exposure' as const, want: ['tbe'], give: m('give.tbe'), why: [m('why.tbe')], cites: [cite('tbeArea'), cite('tbeWho'), cite('tbePay')] }
  if (t === 'no') return make('none', m('head.noTicks'), { calc, why: [m('why.noTicks')], cites: [cite('tbeNoExposure')] })
  if (c.residence === 'TI') base.cites.push(cite('tbePayTicino'))
  const notes = n && t === undefined ? [m('note.ticks')] : []
  if (c.risk.immuno) notes.push(m('note.tbe4'))
  if (n === 0) {
    if (t === undefined) return make('info', m('head.ticks'), { ...base, open: true, doses: 3, first: true })
    return make('catchup', m('head.start3'), { ...base, from: c.visit, doses: 3, first: true, notes: [...notes, m('note.tbeFast')], cites: [...base.cites, cite('tbeSchedule'), cite('tbeFast')] })
  }
  if (n < 3) {
    const from = n === 1 ? addMonths(shots[0].date, 1) : max(addMonths(shots[0].date, 6), addMonths(shots[1].date, 5))
    calc.push(step(n === 1 ? 'calc.plus1' : 'calc.tbe3', fmt(from)))
    return make('catchup', m(from > c.visit ? 'head.doseNFrom' : 'head.doseNSince', { n: n + 1, date: fmt(from) }), { ...base, from, doses: 3 - n, notes, why: [m('why.series', { n, of: 3 })], cites: [cite('tbeSchedule'), cite('noRestart'), ...base.cites] })
  }
  // A third dose a few weeks after the second does not complete the series with every vaccine.
  const [, two, three] = shots, early = n === 3 && two.precision === 'day' && three.precision === 'day' && three.date < addDays(addMonths(two.date, 5), -14)
  if (early) return make('info', m('head.tbeEarly'), { ...base, doses: 1, notes, why: [m('why.tbeEarly', { a: fmt(two.date), b: fmt(three.date) })], cites: [cite('tbeSchedule'), cite('tbeGap'), ...base.cites] })
  const from = addYears(last!.date, 10)
  calc.push(step('calc.plus10y', fmt(from)))
  const cites = [cite('tbeBooster'), ...base.cites]
  if (from > c.visit) return make('ok', m('head.okUntil', { date: fmt(from) }), { ...base, from, notes, cites, give: undefined })
  return make('booster', m('head.since', { date: fmt(from) }), { ...base, from, doses: 1, notes, cites })
}

// ------------------------------------------------------------------------------------------------
/** Plan 2026, table 4: how many tetanus doses the basic series needs, by age at the first dose. */
export function tetanusNeed(firstAge: number, count: number, longAgo = false): { missing: number; complete: boolean } {
  if (firstAge < 1) return { missing: count >= 5 ? 0 : count === 4 ? (longAgo ? 2 : 1) : count === 3 ? 2 : 3, complete: count >= 5 }
  if (firstAge < 7) return { missing: count >= 4 ? 0 : count === 3 ? 1 : count === 2 ? 2 : 3, complete: count >= 4 }
  return { missing: Math.max(0, 3 - count), complete: count >= 3 }
}

export function dtp(c: Ctx): Due {
  const t = given(c, 'T'), n = t.length, first = t[0], last = t.at(-1), pert = given(c, 'P').at(-1), ipv = given(c, 'IPV'), polio = ipv.length
  const birthday = (a: number) => addYears(c.birth, a), preg = pregnantAgain(c), immuno = c.risk.immuno > 0
  const cites: Cite[] = [cite('dtpTable'), cite('dtpTetanusCounts')], notes: Msg[] = [m('note.dtShortage')], conflicts: Conflict[] = []
  const calc = [step('calc.age', c.age), step('calc.tetanus', n), step('calc.last', last ? dateText(last) : m('calc.none'))]
  const common = { calc, conflicts, want: ['dtp'], basis: 'age' as const }
  if (polio < 3) notes.push(m('note.polio', { n: polio }))
  else if (ipv.filter(s => ageAt(c.birth, s.date) >= 1).length === 0) notes.push(m('note.polioInfant'))

  const firstAge = first ? ageAt(c.birth, first.date) : 99, lastAge = last ? ageAt(c.birth, last.date) : 99
  const gap = c.age < 25 ? 10 : c.age === 25 ? 2 : c.age < 65 ? 20 : 10 // column of table 4 for this age
  const need = last ? tetanusNeed(firstAge, n, addYears(last.date, gap) <= c.visit) : { missing: 3, complete: false }
  const basicDone = firstAge < 1 ? n >= 4 : n >= 3
  const stage = m(firstAge < 1 ? 'calc.under1' : firstAge < 7 ? 'calc.age1to6' : 'calc.over6')

  // Pregnancy: pertussis in every pregnancy from week 13, whatever was given before it.
  const during = preg && pert ? sinceWeek13(c, pert.date) : 'no'
  const pregCites = [cite('pertussisPregnant'), cite('pertussisPregnantTime'), cite('pertussisPayPregnant')]
  // Before week 13 the pertussis dose waits; a basic series that is missing is still caught up.
  const early = on(c, 'pregnancy') === 'w12'
  if (early && need.complete) return make('none', m('head.pertussis13'), { ...common, basis: 'pregnancy', why: [m('why.pertussisPregnant')], cites: pregCites })
  if (early) notes.push(m('head.pertussis13'))
  if (!early && during === 'maybe') return make('info', m('head.pertussisWhen', { date: dateText(pert!) }), { ...common, basis: 'pregnancy', doses: 1, give: m('give.dtpa'), want: ['dtpa'], why: [m('why.pertussisPregnant')], notes, cites: pregCites })
  if (!early && preg && during === 'no') {
    const from = last ? max(c.visit, addDays(last.date, 28)) : c.visit, series = !need.complete
    if (series) calc.push(step('calc.firstAge', n ? stage : m('calc.none')), step('calc.missing', need.missing))
    if (on(c, 'pregnancy') === 'w37') notes.push(m('note.pertussisLate'))
    return make('booster', m('head.pertussisPregnant'), { ...common, basis: 'pregnancy', from, doses: series ? need.missing : 1, primary: series && !basicDone, give: m(series || polio < 3 ? 'give.dtpaIpv' : 'give.dtpa'), giveNext: m('give.dtIpv'),
      why: [m('why.pertussisPregnant'), ...(series ? [m('why.alsoMissing', { n: need.missing })] : [])], notes, cites: series ? [...pregCites, cite('dtpTable'), cite('dtpSeries')] : pregCites, want: [series || polio < 3 ? 'dtpa-ipv' : 'dtpa'] })
  }

  // Contact with an infant, or a birth without the dose in pregnancy.
  const birth = on(c, 'postpartum'), baby = !preg && (on(c, 'baby') || birth) && (!pert || addYears(pert.date, 10) <= c.visit)
  const babyCites = [cite(birth ? 'pertussisBirth' : 'pertussisBaby'), cite('pertussisGap')], babyWhy = m(birth ? 'why.pertussisBirth' : 'why.pertussisBaby')
  if (n === 0) {
    // Without a booklet the footnote to table 4 decides: probably vaccinated before, one dose and the antibodies decide;
    // otherwise, or not known, as never vaccinated. Until the question is answered the status stays open.
    const said = c.record === 'none' ? c.facts['tetanusSaid'] : 'no'
    if (said === 'yes') {
      const pa = c.age === 25 || baby
      return make('catchup', m('head.tetanusSaid'), { ...common, from: c.visit, doses: 1, first: true, give: m(pa ? 'give.dtpaIpv' : 'give.dtIpv'), want: [pa ? 'dtpa-ipv' : 'dtp-ipv'],
        why: [m('why.tetanusSaid'), ...(baby ? [babyWhy] : [])], notes: [...notes, m('note.tetanusAntibodies')], cites: [cite('dtpUnknown'), cite('dtpTable'), ...(baby ? babyCites : [])] })
    }
    const unknown = said !== 'no', none = c.record === 'none' && !unknown, teen = c.age < 25 && !unknown, pa = c.age === 25 || teen || baby
    return make(unknown ? 'info' : 'catchup', m(unknown ? 'head.noRecord' : none ? 'head.tetanusNone' : 'head.noTetanus'), { ...common, from: c.visit, doses: 3, first: true, primary: true, give: m(pa ? 'give.dtpaIpv' : 'give.dtIpv'), giveNext: m('give.dtIpv'), want: [pa ? 'dtpa-ipv' : 'dtp-ipv'],
      why: [m(none ? 'why.tetanusNone' : 'why.tetanusUnknown'), ...(baby ? [babyWhy] : [])], notes, cites: [cite(none ? 'dtpUnknownAlt' : 'dtpUnknown'), cite(baby && c.age > 25 ? 'dtpBaby' : c.age <= 25 ? 'dtp11' : 'dtpSeries'), cite('dtpTable')] })
  }
  calc.push(step('calc.firstAge', stage))
  if (!need.complete) {
    const from = max(addMonths(last!.date, need.missing === 1 ? 6 : 2), birthday(16))
    calc.push(step('calc.missing', need.missing))
    const pa = c.age === 25 || (c.age < 25 && (!pert || need.missing === 3)) || baby
    return make('catchup', m(basicDone ? 'head.missingN' : 'head.tetanusMissing', { n: need.missing }), { ...common, from, doses: need.missing, primary: !basicDone, give: m(pa ? 'give.dtpaIpv' : 'give.dtIpv'), giveNext: m('give.dtIpv'), want: [pa ? 'dtpa-ipv' : 'dtp-ipv'],
      why: [m('why.tetanusTable', { n, missing: need.missing }), ...(baby ? [babyWhy] : [])], notes, cites: [...cites, cite('noRestart'), cite('dtpSeries'), ...(baby ? babyCites : [])] })
  }

  // Basic series complete: when is the next booster due?
  let next: Iso, rule: Msg, at25 = false
  const c20 = addYears(last!.date, 20), c10 = addYears(last!.date, 10), ready = max(birthday(25), addYears(last!.date, 2))
  if (c.age < 26 && lastAge < 25 && ready < birthday(26)) {
    // The dose with pertussis at 25 is still ahead. After six doses nothing is needed before it, otherwise ten years.
    const ten = max(c10, birthday(16)), six = firstAge < 1 && n >= 6 && !immuno
    at25 = six || c.age === 25 || ten >= ready
    next = at25 ? ready : ten
    rule = m(at25 ? 'rule.at25' : immuno ? 'rule.immuno' : 'rule.16to24')
    cites.push(cite('dtp25'), ...(ready > birthday(25) ? [cite('dtp25Gap')] : []), ...(immuno && !at25 ? [cite('dtpImmuno')] : []))
    if (six && c.age < 25 && ten <= c.visit) conflicts.push({ text: m('conflict.dt16', { a: fmt(ready), b: fmt(ten) }), a: cite('dtpTable'), b: cite('dtpPay16') })
  } else if (immuno) {
    next = c10; rule = m('rule.immuno'); cites.push(cite('dtpImmuno'))
  } else if (lastAge >= 65) {
    next = c10; rule = m('rule.10from65'); cites.push(cite('dtpIntervals'))
  } else if (lastAge >= 16 && lastAge < 25) {
    next = c10; rule = m('rule.10before25'); cites.push(cite('dtp1624'))
    if (c10 <= c.visit && c20 > c.visit && c.age < 65) conflicts.push({ text: m('conflict.dt25', { a: fmt(c10), b: fmt(c20) }), a: cite('dtp1624'), b: cite('dtpPay10') })
  } else {
    next = c20; rule = m('rule.20'); cites.push(cite('dtpIntervals'))
    if (c.age >= 65) {
      cites.push(cite('dtp65'))
      if (c10 <= c.visit && c20 > c.visit) conflicts.push({ text: m('conflict.dt65', { a: fmt(c20), b: fmt(c10) }), a: cite('dtp65'), b: cite('dtpPay10') })
    }
  }
  cites.push(cite('dtpPay10'))
  calc.push(step('calc.lastAge', lastAge), step('calc.rule', rule), step('calc.next', fmt(next)))
  if (next <= c.visit) {
    const never = c.age < 26 && !pert, pa = at25 || never || baby, kind = polio < 3 ? (pa ? 'give.dtpaIpv' : 'give.dtIpv') : pa ? 'give.dtpa' : 'give.dtp'
    return make('booster', m('head.since', { date: fmt(next) }), { ...common, from: next, doses: 1, give: m(kind), want: [polio < 3 ? (pa ? 'dtpa-ipv' : 'dtp-ipv') : pa ? 'dtpa' : 'dtp'],
      why: [rule, ...(baby ? [babyWhy] : []), ...(never && !at25 ? [m('why.pertussisNever')] : [])], notes, cites: [...cites, ...(baby ? babyCites : []), ...(never && !at25 ? [cite('pertussisFirst')] : [])] })
  }
  if (baby) {
    const from = max(addDays(last!.date, 28), c.visit)
    return make('booster', m('head.pertussisBaby'), { ...common, basis: 'contact', from, doses: 1, give: m('give.dtpa'), why: [babyWhy], notes, cites: [...babyCites, cite('pertussisPay')], want: ['dtpa'] })
  }
  if (polio < 3) {
    const miss = 3 - polio, from = polio ? max(c.visit, addMonths(ipv.at(-1)!.date, miss === 1 ? 6 : 2)) : c.visit
    return make('catchup', m('head.polioMissing', { n: miss }), { ...common, from, doses: miss, primary: true, give: m('give.polio'), want: ['dtp-ipv', 'dtpa-ipv'], why: [m('why.polio', { n: polio }), m('why.tetanusFine', { date: fmt(next) })], cites: [cite('polioAny'), cite('polioSeries'), cite('polioPay'), ...cites] })
  }
  const quiet = notes.filter(x => x.k === 'note.polioInfant'), more = quiet.length ? [...cites, cite('polioInfant')] : cites
  if (during === 'yes') return make('ok', m('head.pregnancyDone', { date: dateText(pert!) }), { ...common, from: next, why: [m('why.pertussisPregnant'), rule], cites: [...pregCites, ...more], notes: quiet })
  return make('ok', m(at25 ? 'head.at25' : 'head.okUntil', { date: fmt(next) }), { ...common, from: next, why: [rule], cites: more, notes: quiet })
}

// ------------------------------------------------------------------------------------------------
/** ACWY and B are two vaccines with their own doses, intervals and boosters. */
export function mening(c: Ctx): Due {
  const acwy = given(c, 'MenACWY'), b = given(c, 'MenB'), risk = hits(c, 'men'), exp = on(c, 'menExposure')
  const teen = c.age < 20, t20 = addYears(c.birth, 20), y11 = addYears(c.birth, 11), last20 = addDays(t20, -1)
  const calc = [step('calc.age', c.age), step('calc.acwy', acwy.length ? acwy.map(dateText).join(', ') : m('calc.none')), step('calc.menb', b.length ? b.map(dateText).join(', ') : m('calc.none'))]
  const base = { calc, want: ['mening'] }
  if (exp === 'case') return make('info', m('head.menCase'), { ...base, basis: 'case', postExposure: true, doses: 1, why: [m('why.menCase')], cites: [cite('orderExposure'), cite('menPayCase')] })
  const ill = risk.length > 0, stay = exp === 'recruit' || exp === 'lab'
  if (!ill && !exp && !teen) {
    const open = maybes(c, 'men')
    if (open.length) return unclear(open, { ...base, basis: 'risk', first: true, give: m('give.menBoth'), doses: 4 })
    return make('none', m('head.notRecommended'), { calc, why: [m('why.menNone')], cites: [cite('menWho'), cite('menRisk')] })
  }

  interface Line { give: MsgKey; doses: number; from: Iso; gaps: number[]; booster: boolean; next?: Iso; first: boolean; offLabel: boolean }
  const line = (give: MsgKey, shots: Shot[], need: number, gap: number, again: boolean): Line => {
    const list = again ? shots : shots.filter(s => s.date >= y11), last = list.at(-1), x = { give, gaps: [] as number[], booster: false, first: !list.length, offLabel: give === 'give.menB' && c.age >= 25 }
    if (list.length < need) return { ...x, doses: need - list.length, from: last ? addMonths(last.date, 1) : c.visit, gaps: Array(need - list.length - 1).fill(gap) }
    const next = again && last ? addYears(last.date, 5) : undefined
    return next && next <= c.visit ? { ...x, doses: 1, from: next, booster: true } : { ...x, doses: 0, from: next ?? c.visit, next }
  }
  const A = line('give.menA', acwy, ill ? 2 : 1, 2, ill || !!exp)
  const B = ill || stay ? line('give.menB', b, 2, 2, true) : line('give.menB', b, teen ? 2 : 0, 1, false)
  const due = [A, B].filter(x => x.doses > 0)

  const why: Msg[] = [], cites: Cite[] = []
  if (ill) { why.push(...riskWhy(risk)); cites.push(cite('menRisk'), ...riskCites(risk), cite('menA2'), cite('menB2'), cite('menRiskBooster'), cite('menPayRisk')) }
  if (exp) { why.push(m(`why.men.${exp}` as 'why.men.travel')); cites.push(cite('menRisk', exp === 'recruit' ? 'Rekruten / Rekrutinnen' : exp === 'lab' ? 'Personal von Laboratorien, welche mit Meningokokken arbeiten' : 'Reisenden in Endemiegebiete (Reisedauer > 1 Monat) oder Epidemiegebiete (auch bei kurzem Aufenthalt)'), ...(stay ? [cite('menBWho')] : []), cite('menPayTravel')) }
  if (teen) { why.push(m('why.menTeen', { date: fmt(last20) })); cites.push(cite('menWho'), cite('menUntil20'), cite('menB'), cite('menPayACWY'), cite('menPayB')); calc.push(step('calc.until', fmt(last20))) }
  const off = due.some(x => x.offLabel)
  if (off) cites.push(cite('menBAge'))
  // Up to 19 the first doses are insured for everyone; what only the trip or the job asks for is not.
  const basis: Due['basis'] = ill ? 'risk' : teen && !due.some(x => x.booster) ? 'age' : 'travel'
  const x = { ...base, why, cites, basis, offLabel: off, until: teen && !ill && !exp ? last20 : undefined }
  for (const [k, l] of [['calc.boostA', A], ['calc.boostB', B]] as const) if (l.next ?? (l.booster && l.from)) calc.push(step(k, fmt((l.next ?? l.from)!)))
  if (!due.length) {
    const next = [A.next, B.next].filter((d): d is Iso => !!d)
    return next.length ? make('ok', m('head.okUntil', { date: fmt(min(...next)) }), { ...x, from: min(...next) }) : make('ok', m('head.completeTeen'), x)
  }
  const from = min(...due.map(d => d.from)), both = due.length === 2, only = due[0], later = from > c.visit
  const give = m(both ? 'give.menBoth' : only.give), second = !both && only === B && B.doses === 1 && !B.booster
  const head = due.every(d => d.booster) ? m('head.menBoost', { x: m(both ? 'men.both' : only === A ? 'men.a' : 'men.b'), date: fmt(from) })
    : second ? m(later ? 'head.menB2From' : 'head.menB2Since', { date: fmt(from) })
    : later ? m('head.fromDate', { date: fmt(from) })
    : m(both ? 'head.menBoth' : only === A ? 'head.menA' : 'head.menB')
  return make(due.every(d => d.booster) ? 'booster' : 'catchup', head, { ...x, from, doses: due.reduce((n, d) => n + d.doses, 0), first: due.some(d => d.first), give,
    series: due.map((d): Series => ({ give: m(d.give), from: max(d.from, c.visit), gaps: d.gaps, first: d.first, offLabel: d.offLabel })) })
}

// ------------------------------------------------------------------------------------------------
/** Live vaccines: on one day, or at least four weeks apart. */
const afterLive = (c: Ctx) => { const last = entries(c, ['M', 'Mu', 'R', 'VZV', 'ZOSlive']).at(-1); return last ? max(addDays(last.date, 28), c.visit) : c.visit }
/** A live vaccine is possible only before the immune system is weakened. */
function noLive(c: Ctx, calc: Step[]): Due | undefined {
  const waiting = [c.facts.drugs === 'planned' && 'drugs', c.facts.transplant === 'waiting' && 'transplant'].filter((x): x is string => !!x)
  if (c.risk.immuno && c.risk.immunoFacts.every(f => waiting.includes(f)) && !on(c, 'pregnancy'))
    return make('info', m('head.liveBefore'), { calc, doses: 1, why: [m('why.liveBefore')], cites: [cite('liveImmuno'), cite('varicellaRisk')] })
  if (c.risk.immuno || on(c, 'pregnancy')) return make('none', m('head.liveNo'), { calc, why: [m('why.liveNo')], cites: [cite(c.risk.immuno ? 'liveImmuno' : 'livePregnancy')] })
}

export function mmr(c: Ctx): Due {
  const nine = addMonths(c.birth, 9), count = (a: Antigen) => given(c, a).filter(s => s.date >= nine), n = Math.min(count('M').length, count('Mu').length, count('R').length)
  const year = parts(c.birth)[0], calc = [step('calc.birthYear', year), step('calc.doses', n)], early = entries(c, ['M', 'Mu', 'R']).some(s => s.date < nine)
  if (year <= 1963) return make('none', m('head.mmrBefore'), { calc, why: [m('why.mmrBefore')], cites: [cite('mmrBefore')] })
  if (n >= 2) return make('ok', m('head.complete2'), { calc, why: [m('why.mmrDone')], cites: [cite('mmrTwo')] })
  const stop = noLive(c, calc)
  if (stop) return stop
  const from = afterLive(c)
  return make('catchup', m('head.mmr', { n: 2 - n }), { calc, doses: 2 - n, from, first: n === 0, give: m('give.mmr'), why: [m('why.mmr')], notes: early ? [m('note.mmr9')] : [], want: ['mmr'],
    cites: [cite('mmr'), cite('mmrTwo'), ...(early ? [cite('mmr9')] : []), cite(from > c.visit ? 'liveGap' : 'mmrGap'), cite('orderLive')] })
}

export function hpv(c: Ctx): Due {
  const shots = given(c, 'HPV'), n = shots.length, calc = [step('calc.age', c.age), step('calc.doses', n)]
  const started = n ? ageAt(c.birth, shots[0].date) : 99, two = started < 15 && !c.risk.immuno, need = two ? 2 : 3
  const cites = [cite('hpv'), cite('hpvDoses')]
  if (n >= need) return make('ok', m('head.completeN', { n }), { calc, why: [m('why.hpvDone')], cites })
  if (c.age > 26 && started > 26) return make('none', m('head.notRecommended'), { calc, why: [m('why.hpvNone')], cites })
  const from = n ? max(c.visit, addMonths(shots.at(-1)!.date, n === 1 ? (two ? 6 : 2) : 4)) : c.visit
  return make('catchup', m('head.missingN', { n: need - n }), { calc, from, doses: need - n, first: n === 0, give: m('give.hpv'), why: [m(c.age > 26 ? 'why.hpvStarted' : 'why.hpv')], want: ['hpv'],
    cites: n ? [...cites, cite('hpvGaps'), cite('noRestart')] : cites, conflicts: c.age > 26 ? [{ text: m('conflict.hpv'), a: cite('hpv26'), b: cite('hpv') }] : [] })
}

export function hepb(c: Ctx): Due {
  const shots = given(c, 'HBV'), n = shots.length, calc = [step('calc.age', c.age), step('calc.doses', n)]
  const a = n ? ageAt(c.birth, shots[0].date) : 0
  const twoDose = n === 2 && a >= 11 && a < 16 && monthsBetween(shots[0].date, shots[1].date) >= 4
  if (n >= 3 || twoDose) return make('ok', m('head.completeN', { n }), { calc, why: [m(twoDose ? 'why.hepbTwo' : 'why.hepbDone')], cites: [cite(twoDose ? 'hepbTeen' : 'hepb')] })
  const risk = hits(c, 'hbv'), work = on(c, 'contact') === 'work'
  const from = n === 0 ? c.visit : max(c.visit, n === 1 ? addMonths(shots[0].date, 1) : max(addMonths(shots[0].date, 6), addMonths(shots[1].date, 2)))
  const x = { calc, doses: 3 - n, first: n === 0, from, give: m('give.hepb'), want: ['hepb'], why: [...riskWhy(risk), ...(n ? [m('why.hepbOpen')] : [])], cites: [cite('hepbRisk'), ...riskCites(risk), cite('hepb16'), ...(n ? [cite('noRestart')] : [])] }
  if (risk.length) return make('catchup', m('head.missingN', { n: 3 - n }), x)
  if (work) return make('info', m('head.hepbWork'), { ...x, why: [m('why.hepbWork'), ...x.why], cites: [cite('hepbWork'), cite('hepb16'), cite('noWorkTravel')] })
  if (n) return make('info', m('head.hepbStarted', { n }), { ...x, why: [m('why.hepbOpen'), m('why.hepbNone')], cites: [cite('hepb'), cite('hepb16'), cite('noRestart')] })
  return make('none', m('head.hepbRisk'), { calc, why: [m('why.hepbNone')], cites: [cite('hepb'), cite('hepbRisk')] })
}

export function varicella(c: Ctx): Due {
  const n = given(c, 'VZV').length, calc = [step('calc.age', c.age), step('calc.doses', n)], had = c.facts.chickenpox
  if (n >= 2) return make('ok', m('head.complete2'), { calc, cites: [cite('varicella')], why: [m('why.varicellaDone')] })
  if (c.age >= 40) {
    const reason = c.facts.drugs === 'planned' ? 'vor einer immunsuppressiven Behandlung oder Organtransplantation' : c.facts.transplant === 'waiting' ? 'vor einer immunsuppressiven Behandlung oder Organtransplantation' : c.facts.kidney === 'nephrotic' ? 'Personen mit nephrotischem Syndrom' : undefined
    if (reason) return make('info', m('head.varicella40'), { calc, doses: 2 - n, why: [m('why.varicella40')], cites: [cite('varicellaRisk', reason), cite('orderLive')] })
    return make('none', m('head.notRecommended'), { calc, why: [m('why.varicellaOld')], cites: [cite('varicella')] })
  }
  if (had === 'yes') return make('none', m('head.varicellaHad'), { calc, why: [m('why.varicellaHad')], cites: [cite('varicella')] })
  if (had !== 'never') return make('info', m('head.varicellaAsk'), { calc, doses: 2 - n, why: [m('why.varicella')], cites: [cite('varicella')] })
  const stop = noLive(c, calc)
  if (stop) return stop
  const from = afterLive(c)
  return make('catchup', m('head.missingN', { n: 2 - n }), { calc, doses: 2 - n, first: n === 0, from, give: m('give.varicella'), why: [m('why.varicella')], cites: [cite('varicella'), ...(from > c.visit ? [cite('liveGap')] : []), cite('orderLive')], want: ['varicella'] })
}

const RULES: Record<GroupId | ExtraId, (c: Ctx) => Due> = { flu, covid, rsv, zoster, pneumo, dtp, tbe, mening, mmr, hpv, hepb, varicella }
/** Protection that has to be built up again after a stem cell transplant. */
const REBUILD: (GroupId | ExtraId)[] = ['zoster', 'dtp', 'tbe', 'mening', 'hpv', 'hepb']
const COUNTED: Partial<Record<GroupId | ExtraId, Antigen[]>> = { zoster: ['ZOS'], dtp: ['T'], tbe: ['TBE'], mening: ['MenACWY', 'MenB'], mmr: ['M'], hpv: ['HPV'], hepb: ['HBV'], varicella: ['VZV'] }

export function dueFor(g: GroupId | ExtraId, c: Ctx): Due {
  let d = RULES[g](c)
  const add = (note: MsgKey, ...cs: Cite[]) => { d = { ...d, notes: [m(note), ...d.notes], cites: [...d.cites, ...cs] } }
  const needs = d.status === 'catchup' || d.status === 'booster', empty = !entries(c, ANTIGENS[g]).length
  if ((COUNTED[g] ?? []).some(a => given(c, a).length < entries(c, [a]).length)) add('note.tooClose')
  if (c.facts.transplant === 'stem' && REBUILD.includes(g) && d.status !== 'none') {
    add('note.stem', cite('stemCells'))
    if (d.status === 'ok') d = { ...d, status: 'info', headline: m('head.stem') }
  }
  if (on(c, 'pregnancy') && needs && d.basis !== 'pregnancy') add('note.pregnancy', cite('pregnancyInactive'))
  // A page nobody photographed is not the same as "no dose".
  if (c.record === 'booklet' && c.missing.includes(SECTION[g]) && d.status !== 'none' && empty && d.status !== 'ok') { add('note.pageMissing'); d = { ...d, status: 'info', headline: m('head.pageMissing') } }
  // Without a record, "never vaccinated" is only what the customer remembers.
  else if (c.record === 'none' && HISTORY.includes(g) && empty && needs) add('note.noRecord')
  return d
}
const HISTORY: (GroupId | ExtraId)[] = ['zoster', 'pneumo', 'tbe', 'rsv', 'mening', 'covid', 'mmr', 'hpv', 'hepb', 'varicella']
export const ANTIGENS: Record<GroupId | ExtraId, Antigen[]> = {
  flu: ['FLU', 'FLUhd'], covid: ['COV'], rsv: ['RSV'], zoster: ['ZOS', 'ZOSlive'],
  pneumo: ['PCV', 'PCV7', 'PCV10', 'PCV13', 'PCV15', 'PCV20', 'PCV21', 'PPV23'],
  dtp: ['T', 'D', 'P', 'IPV'], tbe: ['TBE'], mening: ['MenACWY', 'MenB', 'MenC', 'MenPS'],
  mmr: ['M', 'Mu', 'R'], hpv: ['HPV'], hepb: ['HBV'], varicella: ['VZV'],
}
