/** May this pharmacy give it? Only the canton decides that; who pays is a separate question (payment.ts). */
import table from '../data/generated/cantons.json' with { type: 'json' }
import { ANTIGENS, m, type Ctx } from './groups.ts'
import type { Canton, Cite, Conflict, Due, GroupId, Msg, Permission, Series, Verdict } from './types.ts'

export interface CantonRule { allowed: 'yes' | 'no' | 'followup'; minAge: number | null; prescription: string; note: string; pharmasuisse: 'yes' | 'no' | 'followup'; status: string; source: string; url: string; date: string; row: number }
export interface CantonInfo { name: string; conditions: string; source: string; url: string; date: string; check: string; status: string; rules: Record<GroupId, CantonRule> }
export const CANTON = table as unknown as Record<Canton, CantonInfo>

/** The free-text conditions of the sheet "Cantons", made explicit. Absent = the text does not mention it. */
interface Conditions {
  /** Whom the canton's text lets pharmacies vaccinate: healthy people; people without particular (vaccination) risk; without particular risk of side effects; without a vaccine-specific risk. */
  only?: 'healthy' | 'risk' | 'sideEffects' | 'vaccineRisk'
  /** Only the pharmaSuisse overview was available; general conditions unknown. */
  unchecked?: boolean
  pregnancy?: 'no' | 'order'
  immuno?: 'no'
  autoimmune?: 'no'
  offLabel?: 'no'
  /** Polio combinations are not covered by the permission. */
  noIpv?: boolean
  /** The cantonal text is older; it may have been extended since. */
  old?: boolean
}
export const CONDITIONS: Record<Canton, Conditions> = {
  AG: { only: 'healthy', pregnancy: 'no' },
  AI: { unchecked: true },
  AR: { pregnancy: 'order', immuno: 'no', autoimmune: 'no' },
  BE: { only: 'healthy' },
  BL: { pregnancy: 'no' },
  BS: {},
  FR: { only: 'risk', noIpv: true },
  GE: {},
  GL: { only: 'healthy', old: true },
  GR: { only: 'risk' },
  JU: { unchecked: true },
  LU: { only: 'risk' },
  NE: { only: 'healthy' },
  NW: { unchecked: true },
  OW: { unchecked: true },
  SG: { pregnancy: 'no', immuno: 'no', autoimmune: 'no', old: true },
  SH: { unchecked: true },
  SO: { only: 'vaccineRisk', pregnancy: 'no' },
  SZ: { only: 'healthy' },
  TG: {},
  TI: { pregnancy: 'no', immuno: 'no', old: true },
  UR: { only: 'healthy' },
  VD: { unchecked: true, noIpv: true },
  VS: { only: 'sideEffects' },
  ZG: { only: 'healthy' },
  ZH: { pregnancy: 'order', immuno: 'no', autoimmune: 'no', offLabel: 'no' },
}

const RANK: Record<Verdict, number> = { yes: 0, check: 1, order: 2, doctor: 3 }
const ipv = (d: Due) => !!d.want?.some(w => w.endsWith('-ipv'))

/** What the canton allows can change which vaccine the pharmacy gives. */
export function adapt(g: GroupId, d: Due, c: Ctx, canton: Canton): Due {
  const cond = CONDITIONS[canton]
  if (!d.give) return d
  if (g === 'dtp' && cond.noIpv && !ipv(d)) return { ...d, give: m('give.dtpaOnly'), want: ['dtpa-only'], notes: d.notes.map(n => (n.k === 'note.polio' ? m('note.polioElsewhere', n.p) : n)) }
  if (g === 'pneumo' && cond.offLabel && d.want?.includes('pneumo-adult')) return { ...d, give: m('give.pneumo21'), want: ['pneumo-21'], notes: d.notes.map(n => (n.k === 'note.pneumoAdult' ? m('note.pneumoTrade') : n)) }
  return d
}

function judge(g: GroupId, d: Due, c: Ctx, canton: Canton): Permission {
  const info = CANTON[canton], rule = info.rules[g], cond = CONDITIONS[canton]
  const here: Cite = { canton, group: g }, general: Cite = { canton }
  const reasons: Msg[] = [], cites: Cite[] = [here], conflicts: Conflict[] = []
  let verdict = 'yes' as Verdict
  const raise = (v: Verdict, why: Msg, ...cs: Cite[]) => {
    if (RANK[v] > RANK[verdict]) verdict = v
    reasons.push(why)
    for (const x of cs) if (!cites.some(y => JSON.stringify(y) === JSON.stringify(x))) cites.push(x)
  }
  const yes = (f: string) => !!c.facts[f] && c.facts[f] !== 'no'
  const pregnant = yes('pregnancy'), immuno = c.risk.immuno > 0, listed = rule.allowed !== 'no' && c.age >= 16

  if (c.age < 16) raise('doctor', m('perm.under16'), { id: 'under16' })
  if (d.postExposure) raise('doctor', m('perm.postExposure'), { id: 'orderExposure' })
  if (yes('allergy')) raise('doctor', m('perm.allergy'), { id: 'anaphylaxis' })
  if (rule.allowed === 'no') {
    raise('doctor', m('perm.notListed', { canton }))
    if (rule.pharmasuisse !== 'no') conflicts.push({ text: m('conflict.pharmasuisse', { canton }), a: here, b: { id: 'pharmasuisse' } })
  }
  if (listed) {
    if (rule.minAge && rule.minAge > 16 && c.age < rule.minAge) {
      raise('doctor', m('perm.minAge', { canton, x: rule.minAge }))
      if (rule.pharmasuisse === 'yes') conflicts.push({ text: m('conflict.pharmasuisseAge', { canton, x: rule.minAge }), a: here, b: { id: 'pharmasuisse' } })
    }
    if (rule.allowed === 'followup') {
      const first = d.first ?? !c.shots.some(s => s.antigens.some(a => ANTIGENS[g].includes(a)))
      raise(first ? 'doctor' : 'yes', m(first ? 'perm.firstByDoctor' : 'perm.followup', { canton }))
    }
    if (g === 'dtp' && cond.noIpv && d.want) {
      raise(ipv(d) ? 'doctor' : 'yes', m(ipv(d) ? 'perm.ipvNeeded' : 'perm.noIpv', { canton }))
      if (ipv(d) && d.status === 'booster') reasons.push(m('perm.ipvInstead', { canton }))
    }

    // The canton's general conditions, in its own words.
    const limited = (x: Msg, advice: boolean) => {
      if (cond.only) raise('check', m(`perm.only.${cond.only}`, { canton, x }), general)
      else if (cond.unchecked) raise('check', m('perm.unchecked', { canton, x }), general)
      else if (advice) raise('yes', m('perm.timing', { x }))
    }
    if (pregnant) {
      if (cond.pregnancy) raise(cond.pregnancy === 'no' ? 'doctor' : 'order', m(cond.pregnancy === 'no' ? 'perm.pregnancyNo' : 'perm.pregnancyOrder', { canton }), general)
      else limited(m('perm.x.pregnancy'), true)
    }
    if (immuno) {
      if (cond.immuno || (g === 'zoster' && canton === 'GR')) raise('doctor', m('perm.immunoNo', { canton }), cond.immuno ? general : here)
      else limited(m('perm.x.immuno'), true)
    }
    if (yes('autoimmune') && cond.autoimmune) raise('doctor', m('perm.autoimmuneNo', { canton }), general)
    const illness = c.risk.illness.some(f => !c.risk.immunoFacts.includes(f))
    if (illness && !pregnant && !immuno && cond.only !== 'vaccineRisk') limited(m('perm.x.illness'), false)
    if (d.offLabel) raise(cond.offLabel ? 'doctor' : 'check', m(cond.offLabel ? 'perm.offLabelNo' : 'perm.offLabel', { canton }), { id: g === 'mening' ? 'menBAge' : 'pneumoTeen' }, ...(cond.offLabel ? [general] : []))
    if (g === 'pneumo' && cond.offLabel && c.age < 65 && d.notes.some(n => n.k === 'note.pneumoTrade') && !d.why.some(w => w.p?.x === 'PCV15') && verdict !== 'doctor') raise('yes', m('perm.pcv21', { canton }), { id: 'pneumoAdult' }, general)
    if (d.primary) raise('order', m('perm.primary', { canton }), { id: 'orderPrimary' })
  }
  if (cond.unchecked && verdict !== 'doctor' && !reasons.some(r => r.k === 'perm.unchecked')) reasons.push(m('perm.uncheckedNote', { canton }))
  if (cond.old) reasons.push(m('perm.old', { canton, date: info.date }))
  if (verdict === 'yes') cites.push({ id: 'cantonsDecide' })
  return { verdict, text: m(`perm.${verdict}`, { canton }), reasons, cites, conflicts }
}

/** The strictest verdict counts for the group; vaccines with their own clock also get their own verdict. */
export function permit(g: GroupId, d: Due, c: Ctx, canton: Canton): { permission: Permission; series?: Series[] } {
  if (!d.series) return { permission: judge(g, d, c, canton) }
  const all = d.series.map(s => judge(g, { ...d, first: s.first, offLabel: s.offLabel }, c, canton))
  const series = d.series.map((s, i) => ({ ...s, verdict: all[i].verdict }))
  const worst = all.reduce((a, b) => (RANK[b.verdict] > RANK[a.verdict] ? b : a)), easier = series.find(s => RANK[s.verdict] < RANK[worst.verdict])
  if (!easier) return { permission: worst, series }
  const split = m('perm.partly', { y: series[all.indexOf(worst)].give, x: easier.give, v: m(`perm.${easier.verdict}`, { canton }) })
  return { permission: { ...worst, reasons: [...worst.reasons, split] }, series }
}
