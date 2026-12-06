import { useState } from 'react'
import { fmt } from '../engine/dates.ts'
import { REFORM, type Plan, type PlanItem } from '../engine/index.ts'
import type { UiKey } from '../i18n/index.ts'
import { useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { Sources } from './Source.tsx'
import type { Action, State, View } from './state.ts'
import { bucketOf, waitsForOthers } from './Results.tsx'

export const itemPay = (i: PlanItem, date: string): UiKey => (date < REFORM && i.pay === 'order' ? 'pay.order' : `pay.${i.pay}`)

export function PlanBox({ s, v, plan, onPlan, dispatch }: { s: State; v: View; plan?: Plan; onPlan: (id: Plan['id']) => void; dispatch: (a: Action) => void }) {
  const { t, say, group, short } = useText(), r = v.result!
  // a group still waiting for an older booklet gets no verdict yet, here as in the list
  const waiting = (id: string) => r.groups.some(g => g.group === id && waitsForOthers(g, s))
  const open = r.groups.some(g => bucketOf(g.due, s.visit) === 'info' || waitsForOthers(g, s))
  const elsewhere = r.elsewhere.filter(i => !s.skip.includes(i.group) && !waiting(i.group)), off = s.skip.filter(g => r.groups.some(x => x.group === g && (x.due.status === 'booster' || x.due.status === 'catchup') && (x.permission.verdict === 'yes' || x.permission.verdict === 'check')))
  if (!r.plans.length && !elsewhere.length && !off.length) return null
  const together = plan?.visits.some(x => x.items.length > 1), rsv = plan?.visits.some(x => x.items.some(i => i.group === 'rsv') && x.items.some(i => i.group === 'flu' || i.group === 'covid'))
  const summary = (p: Plan) => [p.visits.length === 1 ? t('plan.visit1') : t('plan.visits', { n: p.visits.length }), p.selfPaid ? t('plan.self', { n: p.selfPaid }) : p.toCheck ? '' : t('plan.selfNone'), p.toCheck ? t('plan.toCheck', { n: p.toCheck }) : ''].filter(Boolean).join(', ')
  return (
    <section className="card plan">
      <header><h2>{t('plan.title')}</h2></header>
      {plan ? <>
        {r.plans.length > 1 ? (
          <div className="plans" role="radiogroup" aria-label={t('plan.title')}>
            {r.plans.map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={p.id === plan.id} onClick={() => onPlan(p.id)}>
                <span className="radio" aria-hidden="true" /><b>{t(`plan.${p.id}`)}</b><span>{summary(p)}</span>
              </button>
            ))}
          </div>
        ) : <p className="where">{summary(plan)}</p>}
        <ol className="visits">
          {plan.visits.map(x => (
            <li key={x.date}>
              <h3 className="num">{x.date === s.visit ? t('plan.today') : fmt(x.date)}{x.items.length > 1 && <small>{t('plan.same')}</small>}</h3>
              <ul>{x.items.map((i, n) => (
                <li key={n}>
                  <b>{group(i.group)}</b><span className="pay">{t(itemPay(i, x.date))}</span><span className="give">{say(i.dose)}</span>
                  {x.date === s.visit && <button type="button" className="given" aria-pressed={s.given.includes(i.group)} onClick={() => dispatch({ do: 'given', group: i.group })}><Icon name="check" size={16} />{t('plan.given')}</button>}
                </li>
              ))}</ul>
            </li>
          ))}
        </ol>
        <p className="law">{t(`plan.why.${plan.id}`)}.</p>
        {together && <div className="together"><p><Icon name="check" size={18} />{t('plan.together')}</p><Sources inline list={[{ id: 'together' }, { id: 'interval' }, ...(rsv ? [{ id: 'rsvTogether' as const }] : [])]} /></div>}
      </> : <p className="where">{t(open ? 'plan.noneOpen' : elsewhere.length ? 'plan.noneHere' : 'plan.none')}</p>}
      {off.length > 0 && <p className="where off">{t('plan.off', { list: off.map(short).join(', ') })} {off.map(g => <button key={g} type="button" className="link" onClick={() => dispatch({ do: 'skip', group: g })}>{t('plan.include')}</button>).slice(0, 1)}</p>}
      {elsewhere.length > 0 && <div className="elsewhere"><h3>{t('plan.elsewhere')}</h3><ul>{elsewhere.map(i => <li key={i.group}><b>{group(i.group)}</b><span>{t(`here.${i.verdict}`)}</span></li>)}</ul></div>}
    </section>
  )
}
/** What the counter bills today. The app itself sends nothing to an insurer. */
export function Bill({ s, v, plan }: { s: State; v: View; plan?: Plan }) {
  const { t, group } = useText(), r = v.result!
  const today = plan?.visits.find(x => x.date === s.visit)?.items ?? [], given = today.filter(i => s.given.includes(i.group)), list = given.length ? given : today
  if (!list.length) return null
  const later = (g: PlanItem['group']) => r.groups.find(x => x.group === g)?.payment.later
  const insured = list.some(i => i.pay !== 'never' && i.pay !== 'self')
  return (
    <section className="card bill">
      <header><h2>{t(given.length ? 'bill.given' : 'bill.title')}</h2></header>
      <ul>{list.map(i => (
        <li key={i.group}><b>{group(i.group)}</b><span className={`pay ${i.pay}`}>{t(itemPay(i, s.visit))}</span>{s.visit < REFORM && i.pay === 'order' && later(i.group) === 'covered' && <small>{t('pay.orderLater')}</small>}</li>
      ))}</ul>
      {insured && <div className="law"><p>{t('bill.basis')}</p><Sources inline list={[{ id: 'franchise' }, ...(s.visit < REFORM ? [{ id: 'reform' as const }] : [])]} /></div>}
      <p className="where"><Icon name="check" size={16} />{t('bill.sent')}</p>
    </section>
  )
}

export function usePlan(v: View) {
  const [id, setId] = useState<Plan['id']>('soon'), list = v.result?.plans ?? []
  return { plan: list.find(p => p.id === id) ?? list[0], setId }
}
