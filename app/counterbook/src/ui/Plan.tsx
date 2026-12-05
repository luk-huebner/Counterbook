import { useState } from 'react'
import { fmt } from '../engine/dates.ts'
import { REFORM, type Plan, type PlanItem } from '../engine/index.ts'
import type { UiKey } from '../i18n/index.ts'
import { useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { Sources } from './Source.tsx'
import type { Action, State, View } from './state.ts'

export const itemPay = (i: PlanItem, date: string): UiKey => (date < REFORM && i.pay === 'order' ? 'pay.order' : `pay.${i.pay}`)

export function PlanBox({ s, v, plan, onPlan, dispatch }: { s: State; v: View; plan?: Plan; onPlan: (id: Plan['id']) => void; dispatch: (a: Action) => void }) {
  const { t, say, group, short } = useText(), r = v.result!
  const elsewhere = r.elsewhere.filter(i => !s.skip.includes(i.group)), off = s.skip.filter(g => r.groups.some(x => x.group === g && (x.due.status === 'booster' || x.due.status === 'catchup') && (x.permission.verdict === 'yes' || x.permission.verdict === 'check')))
  if (!r.plans.length && !elsewhere.length && !off.length) return null
  const together = plan?.visits.some(x => x.items.length > 1), rsv = plan?.visits.some(x => x.items.some(i => i.group === 'rsv') && x.items.some(i => i.group === 'flu' || i.group === 'covid'))
  return (
    <section className="plan">
      <header className="sum"><h2>{t('plan.title')}</h2></header>
      {plan ? <>
        {r.plans.length > 1 && (
          <div className="tabs" role="tablist" aria-label={t('plan.title')}>
            {r.plans.map(p => (
              <button key={p.id} type="button" role="tab" aria-selected={p.id === plan.id} onClick={() => onPlan(p.id)}>
                <b>{t(`plan.${p.id}`)}</b>
                <span>{[p.visits.length === 1 ? t('plan.visit1') : t('plan.visits', { n: p.visits.length }), p.selfPaid ? t('plan.self', { n: p.selfPaid }) : p.toCheck ? '' : t('plan.selfNone'), p.toCheck ? t('plan.toCheck', { n: p.toCheck }) : ''].filter(Boolean).join(', ')}</span>
              </button>
            ))}
          </div>
        )}
        <p className="where">{t(`plan.why.${plan.id}`)}.</p>
        <ol className="visits">
          {plan.visits.map(x => (
            <li key={x.date}>
              <h3 className="num">{x.date === s.visit ? t('plan.today') : fmt(x.date)}{x.items.length > 1 && <small>{t('plan.same')}</small>}</h3>
              <ul>{x.items.map((i, n) => <li key={n}><b>{group(i.group)}</b><span className="give">{say(i.dose)}</span><span className="pay">{t(itemPay(i, x.date))}</span></li>)}</ul>
            </li>
          ))}
        </ol>
        {together && <div className="together"><p><Icon name="check" size={18} />{t('plan.together')}</p><Sources inline list={[{ id: 'together' }, { id: 'interval' }, ...(rsv ? [{ id: 'rsvTogether' as const }] : [])]} /></div>}
      </> : <p className="where">{t('plan.none')}</p>}
      {off.length > 0 && <p className="where">{t('plan.off', { list: off.map(short).join(', ') })} {off.map(g => <button key={g} type="button" className="link" onClick={() => dispatch({ do: 'skip', group: g })}>{t('plan.include')}</button>).slice(0, 1)}</p>}
      {elsewhere.length > 0 && <div className="elsewhere"><h3>{t('plan.elsewhere')}</h3><ul>{elsewhere.map(i => <li key={i.group}><b>{group(i.group)}</b><span>{t(`here.${i.verdict}`)}</span></li>)}</ul></div>}
    </section>
  )
}
export function usePlan(v: View) {
  const [id, setId] = useState<Plan['id']>('soon'), list = v.result?.plans ?? []
  return { plan: list.find(p => p.id === id) ?? list[0], setId }
}
