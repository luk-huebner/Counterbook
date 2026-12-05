/** Who pays? Before and from 1 January 2027, for a vaccination given in the pharmacy. */
import { m, type Ctx } from './groups.ts'
import type { PassageId } from '../data/passages.ts'
import type { MsgKey } from '../i18n/engine.ts'
import type { Canton, Cite, Due, GroupId, Msg, Pay, Payment } from './types.ts'

export const REFORM = '2027-01-01'

const same = (x: Pay, why: MsgKey, ...ids: PassageId[]): Payment => ({ now: x, later: x, reasons: [m(why)], cites: ids.map(id => ({ id })) })
/** Nobody can say who pays while it is open whether the vaccination is recommended. */
export const openPayment = () => same('check', 'pay.open', 'onlyListed')

export function payment(g: GroupId, d: Due, c: Ctx, pharmacy: Canton): Payment {
  if (g === 'rsv' && d.basis !== 'pregnancy') return same('never', 'pay.rsv', 'rsvPay')
  if (d.basis === 'contact') return g === 'dtp' ? same('never', 'pay.indirect', 'pertussisPay', 'onlyListed') : same('never', 'pay.contact', 'noWorkTravel', 'onlyListed')
  if (d.basis === 'travel') return g === 'mening' ? same('never', 'pay.travel', 'menPayTravel', 'noWorkTravel') : same('never', 'pay.travel', 'noWorkTravel')
  if (d.basis === 'case') return same('order', 'pay.case', 'menPayCase', 'orderExposure')
  if (d.open) return openPayment()
  if (d.basis === 'optional' || !d.basis) return same('never', 'pay.notIndicated', 'onlyListed')
  if (g === 'pneumo' && c.age < 18) return same('never', 'pay.pneumoTeen', 'pneumoPayAges')

  // Listed indication: the insurance pays. What is open is whether a doctor has to order it.
  let now: Pay = 'order', later: Pay = 'covered'
  const reasons: Msg[] = [], cites: Cite[] = []
  const add = (why: Msg, ...more: Cite[]) => { reasons.push(why); cites.push(...more) }
  const yes = (f: string) => !!c.facts[f] && c.facts[f] !== 'no'
  const exceptions: [boolean, MsgKey, PassageId][] = [
    [yes('pregnancy'), 'pay.x.pregnancy', 'orderPregnancy'],
    [c.risk.immuno > 0, 'pay.x.immuno', 'orderImmuno'],
    [!!d.primary, 'pay.x.primary', 'orderPrimary'],
    [c.record === 'none' && !d.seasonal && d.doses > 0 && !d.primary, 'pay.x.unknown', 'orderUnknown'],
  ]
  for (const [applies, k, id] of exceptions) if (applies) { later = 'order'; add(m('pay.orderStill', { x: m(k) }), { id }) }
  if (later === 'order') cites.push({ id: 'orderIntro' })
  const check = (from: 'now' | 'later', why: MsgKey, ...more: Cite[]) => { if (from === 'now') now = 'check'; later = 'check'; add(m(why), ...more) }

  if (c.record === 'none' && d.seasonal && later === 'covered') check('later', 'pay.noRecordSeason', { id: 'orderUnknown' })
  if (g === 'flu' && d.notes.some(n => n.k === 'note.fluMetabolic')) check('now', 'pay.fluMetabolic', { id: 'fluPayRisk', line: 'Diabetes mit Auswirkung auf die Funktion von Herz, Lungen oder Nieren' })
  if (g === 'flu' && d.want?.includes('flu-high')) add(m('pay.fluHigh'), { id: 'fluHighPay' })
  if (g === 'pneumo' && c.age < 65) add(m('pay.pneumo1864'), { id: 'pneumoPayJuly' }, { id: 'pneumo1864' })
  if (g === 'pneumo' && d.notes.some(n => n.k === 'note.pneumoExtra')) check('now', 'pay.pneumoExtra', { id: 'pneumoPayExtra' })
  if (g === 'zoster' && c.age < 65 && !c.risk.immuno) check('later', 'pay.zosterWeak', { id: 'zosterPay50' }, { id: 'orderImmuno' })
  if (g === 'mening' && d.offLabel) check('now', 'pay.licence', { id: 'licence' }, { id: 'menBAge' })
  if (g === 'tbe') reasons.push(m('pay.tbeWork'))
  if (later !== 'order') add(m('pay.reform'), { id: 'reform' }, { id: 'reformDate' })
  add(m('pay.franchise'), { id: 'franchise' })
  if (pharmacy === 'TI') reasons.push(m('pay.ti'))
  return { now, later, reasons, cites }
}

export const payOn = (p: Payment, date: string): Pay => (date < REFORM ? p.now : p.later)
