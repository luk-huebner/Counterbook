import { useEffect, useState } from 'react'
import { addDays, fmt } from '../engine/dates.ts'
import { FACT, REFORM, type Cite, type Due, type ExtraResult, type GroupResult, type Pay, type Payment, type Verdict } from '../engine/index.ts'
import type { UiKey } from '../i18n/index.ts'
import { PRODUCT_SOURCE, productsFor } from '../data/products.ts'
import { OWN, type Action, type State, type View } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon, type IconName } from './icons.tsx'
import { Disagree, Sources, uniqueCites, useCiteName } from './Source.tsx'

export const needed = (d: Due) => d.status === 'booster' || d.status === 'catchup'
export type Bucket = 'due' | 'later' | 'info' | 'ok' | 'none'
export const bucketOf = (d: Due, visit: string): Bucket => (needed(d) ? ((d.from ?? visit) > visit ? 'later' : 'due') : (d.status as Bucket))
export function stampOf(d: Due, visit: string): { key: UiKey; tone: string } {
  const b = bucketOf(d, visit)
  if (b === 'due') return d.seasonal ? { key: 'status.season', tone: 'due' } : d.status === 'booster' ? { key: 'status.booster', tone: 'due' } : { key: 'status.catchup', tone: 'catchup' }
  return { key: b === 'later' ? 'status.later' : b === 'info' && d.headline.k === 'head.entry' ? 'status.unsure' : b === 'info' && d.headline.k === 'head.zosterActive' ? 'status.wait' : `status.${b}`, tone: b }
}
const HERE: Record<Verdict, IconName> = { yes: 'check', check: 'alert', order: 'alert', doctor: 'cross' }

/** What today's customer needs to know about the bill in three words. */
export function payLabel(p: Payment, date: string): UiKey {
  const now: Pay = date < REFORM ? p.now : p.later
  return date < REFORM && now === 'order' && p.later === 'covered' ? 'pay.orderLater' : `pay.${now}`
}

export function Results({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t, say } = useText(), r = v.result!
  const [open, setOpen] = useState<Set<string>>(new Set())
  useEffect(() => { if (s.focus.length) setOpen(new Set([s.focus[0]])) }, [s.focus])
  const toggle = (g: string) => setOpen(o => { const n = new Set(o); if (!n.delete(g)) n.add(g); return n })
  const asked = r.groups.filter(g => s.focus.includes(g.group)), rest = r.groups.filter(g => !s.focus.includes(g.group))
  const of = (b: Bucket) => rest.filter(g => bucketOf(g.due, s.visit) === b).sort((a, c) => ((a.due.from ?? '') < (c.due.from ?? '') ? -1 : 1))
  const sections: [UiKey, GroupResult[]][] = [['sec.asked', asked], ['sec.due', of('due')], ['sec.later', of('later')], ['sec.info', of('info')], ['sec.ok', of('ok')], ['sec.none', of('none')]]
  const all = (b: Bucket) => r.groups.filter(g => bucketOf(g.due, s.visit) === b), due = all('due')
  const here = due.filter(g => g.permission.verdict === 'yes' || g.permission.verdict === 'check').length
  return (
    <section className="results" id="result">
      <header className="sum">
        <h2>{t('result.title')}</h2>
        <p>
          <b>{t('sum.due', { n: due.length })}</b>{due.length > 0 && <>, {t('sum.here', { n: here })}</>}
          {all('later').length > 0 && <> · {t('sum.later', { n: all('later').length })}</>}
          {all('info').length > 0 && <> · <b className="openish">{t('sum.info', { n: all('info').length })}</b></>}
          {all('ok').length > 0 && <> · {t('sum.ok', { n: all('ok').length })}</>}
        </p>
      </header>
      {r.stop.map(m => <p key={m.k} className="warn big-warn"><Icon name="alert" /><span>{say(m)}</span></p>)}
      <div className="table">
        <div className="head" aria-hidden="true"><span>{t('plan.include')}</span><span>{t('col.vaccine')}</span><span>{t('col.status')}</span><span>{t('col.here')}</span><span>{t('col.pay')}</span><span /></div>
        {sections.map(([key, list]) => list.length > 0 && (
          <div key={key} className={`part ${key.slice(4)}`}>
            <h3>{t(key)}</h3>
            {list.map(g => <Row key={g.group} g={g} s={s} v={v} open={open.has(g.group)} onToggle={() => toggle(g.group)} dispatch={dispatch} asked={key === 'sec.asked'} />)}
          </div>
        ))}
      </div>
      <Extras list={r.extras} s={s} open={open} toggle={toggle} />
    </section>
  )
}

function Row({ g, s, v, open, onToggle, dispatch, asked }: { g: GroupResult; s: State; v: View; open: boolean; onToggle: () => void; dispatch: (a: Action) => void; asked: boolean }) {
  const { t, say, group } = useText(), name = useCiteName()
  const d = g.due, b = bucketOf(d, s.visit), stamp = stampOf(d, s.visit), plannable = b === 'due' || b === 'later'
  const tell = plannable || (asked && b !== 'ok') || d.headline.k === 'head.onRequest'
  const canPlan = plannable && (g.permission.verdict === 'yes' || g.permission.verdict === 'check')
  return (
    <article className={`row ${b}${open ? ' is-open' : ''}${s.skip.includes(g.group) && canPlan ? ' skipped' : ''}`} id={`g-${g.group}`}>
      <div className="line">
        {canPlan ? <label className="pick" title={t('plan.include')}><input type="checkbox" checked={!s.skip.includes(g.group)} onChange={() => dispatch({ do: 'skip', group: g.group })} /><span className="sr">{t('plan.include')}: {group(g.group)}</span></label> : <span className="pick" />}
        <button type="button" className="main" aria-expanded={open} aria-controls={`d-${g.group}`} onClick={onToggle}>
          <span className="what">
            <b>{group(g.group)}</b>
            <span className="headline">{say(d.headline)}</span>
            {plannable && d.give && <span className="give">{say(d.give)}</span>}
            <span className="cite">{uniqueCites(d.cites).slice(0, 1).map(name).join(' · ')}<u>{t(`detail.${open ? 'hide' : 'show'}${d.calc.length ? 'Calc' : 'Why'}`)}</u></span>
          </span>
          <span className={`stamp ${stamp.tone}`}>{t(stamp.key)}</span>
          <span className={`here ${g.permission.verdict}`}>{tell && <><Icon name={HERE[g.permission.verdict]} size={18} />{t(`here.${g.permission.verdict}`)}</>}</span>
          <span className="pay">{tell && t(payLabel(g.payment, b === 'later' ? d.from! : s.visit))}</span>
          <Icon name="down" />
        </button>
      </div>
      {open && <Detail g={g} s={s} v={v} />}
    </article>
  )
}

function Detail({ g, s, v }: { g: GroupResult; s: State; v: View }) {
  const { t, say } = useText(), d = g.due, b = bucketOf(d, s.visit)
  const products = (b === 'due' || b === 'later' || d.headline.k === 'head.onRequest' || b === 'info') && d.want ? productsFor(d.want, v.age!) : []
  const used = new Set<string>(), fresh = (list: Cite[]) => uniqueCites(list).filter(c => { const k = JSON.stringify(c); if (used.has(k)) return false; used.add(k); return true })
  const dueCites = fresh(d.cites), hereCites = fresh(g.permission.cites), payCites = fresh(g.payment.cites)
  return (
    <div className="detail" id={`d-${g.group}`}>
      <Missing g={g} v={v} />
      <div className="cols">
        <div>
          {d.why.length > 0 && <><h4>{t('detail.why')}</h4><ul>{d.why.map((m, i) => <li key={i}>{say(m)}</li>)}</ul></>}
          {d.calc.length > 0 && <><h4>{t('detail.calc')}</h4><table className="calc"><tbody>{d.calc.map((c, i) => <tr key={i}><th scope="row">{say(c.label)}</th><td className="num">{say(c.value)}</td></tr>)}</tbody></table></>}
          {d.notes.length > 0 && <><h4>{t('detail.notes')}</h4><ul>{d.notes.map((m, i) => <li key={i}>{say(m)}</li>)}</ul></>}
        </div>
        <div>
          <h4>{t('detail.here')}</h4>
          <p>{say(g.permission.text)}</p>
          {g.permission.reasons.length > 0 && <ul>{g.permission.reasons.map((m, i) => <li key={i}>{say(m)}</li>)}</ul>}
          <Sources list={hereCites} />
          <h4>{t('detail.pay')}</h4>
          {s.visit < REFORM && g.payment.now !== g.payment.later
            ? <table className="calc"><tbody><tr><th scope="row">{t('pay.until', { date: fmt(addDays(REFORM, -1)) })}</th><td>{t(`pay.${g.payment.now}`)}</td></tr><tr><th scope="row">{t('pay.from', { date: fmt(REFORM) })}</th><td>{t(`pay.${g.payment.later}`)}</td></tr></tbody></table>
            : <p>{t(`pay.${s.visit < REFORM ? g.payment.now : g.payment.later}`)}</p>}
          {g.payment.reasons.length > 0 && <ul>{g.payment.reasons.map((m, i) => <li key={i}>{say(m)}</li>)}</ul>}
          <Sources list={payCites} />
        </div>
      </div>
      <Disagree list={[...d.conflicts, ...g.permission.conflicts]} />
      {dueCites.length > 0 && <><h4>{t('detail.sources')}</h4><Sources list={dueCites} open={2} /></>}
      {products.length > 0 && (
        <details className="products"><summary><Icon name="down" size={16} />{t('detail.products')}</summary>
          <ul>{products.map(p => <li key={p.name}><span>{p.name}</span><span className={p.supply ? 'in' : 'out'}>{t(p.supply ? 'detail.supply' : 'detail.noSupply')}</span></li>)}</ul>
          <p className="where">{t('detail.supplyNote', { date: PRODUCT_SOURCE.date })}</p>
        </details>
      )}
    </div>
  )
}

/** Says exactly which answer or entry is missing. */
function Missing({ g, v }: { g: Pick<GroupResult, 'blocking' | 'doubts' | 'due'>; v: View }) {
  const { t, say, pair } = useText()
  const groups = [...new Set(g.blocking.map(f => (OWN.includes(f) ? f : FACT[f].group)))]
  return <>
    {g.due.headline.k === 'head.depends' && groups.length > 0 && <p className="missing"><b>{t('detail.missing')}<Colon /></b> {groups.map(x => t(`ask.${x}` as 'ask.heart')).join(' ')}</p>}
    {g.doubts.map(d => {
      const row = v.rows.find(r => r.id === d.doseId)
      return <div key={d.doseId} className="missing"><b>{t('detail.branches')}{row ? ` «${row.dose.label}»` : ''}</b><ul>{d.branches.map((b, i) => <li key={i}>{pair(say(b.label), say(b.headline))}</li>)}</ul></div>
    })}
  </>
}

function Extras({ list, s, open, toggle }: { list: ExtraResult[]; s: State; open: Set<string>; toggle: (g: string) => void }) {
  const { t, say, group } = useText(), show = list.filter(e => e.due.status !== 'none')
  if (!show.length) return null
  return (
    <div className="extras">
      <h3>{t('extras.title')}</h3><p className="where">{t('extras.note')}</p>
      {show.map(e => {
        const stamp = stampOf(e.due, s.visit), on = open.has(e.group)
        return (
          <article key={e.group} className={`row ${bucketOf(e.due, s.visit)}${on ? ' is-open' : ''}`}>
            <div className="line"><span className="pick" /><button type="button" className="main" aria-expanded={on} onClick={() => toggle(e.group)}>
              <span className="what"><b>{group(e.group)}</b><span className="headline">{say(e.due.headline)}</span></span><span className={`stamp ${stamp.tone}`}>{t(stamp.key)}</span><span className="here" /><span className="pay" /><Icon name="down" />
            </button></div>
            {on && <div className="detail">
              {e.due.why.length > 0 && <><h4>{t('detail.why')}</h4><ul>{e.due.why.map((m, i) => <li key={i}>{say(m)}</li>)}</ul></>}
              {e.due.calc.length > 0 && <table className="calc"><tbody>{e.due.calc.map((c, i) => <tr key={i}><th scope="row">{say(c.label)}</th><td className="num">{say(c.value)}</td></tr>)}</tbody></table>}
              {e.due.notes.length > 0 && <ul>{e.due.notes.map((m, i) => <li key={i}>{say(m)}</li>)}</ul>}
              <Disagree list={e.due.conflicts} />
              <Sources list={e.due.cites} open={1} />
            </div>}
          </article>
        )
      })}
    </div>
  )
}
