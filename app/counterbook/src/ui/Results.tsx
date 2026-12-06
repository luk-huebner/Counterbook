import { useEffect, useState } from 'react'
import { About } from './About.tsx'
import { addDays, fmt } from '../engine/dates.ts'
import { FACT, REFORM, type Cite, type Due, type ExtraResult, type GroupResult, type Pay, type Payment, type Verdict } from '../engine/index.ts'
import type { UiKey } from '../i18n/index.ts'
import { PRODUCT_SOURCE, productsFor } from '../data/products.ts'
import { OWN, type Action, type State, type View } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon, type IconName } from './icons.tsx'
import { Disagree, Sources, uniqueCites } from './Source.tsx'
import { PickPhotos } from './Photo.tsx'

/** A booklet without the basic series often has an older companion: until the pharmacist has asked, no verdict is shown for it. */
export const waitsForOthers = (g: GroupResult, s: State) => s.record === 'booklet' && !s.complete && !!g.due.primary && ['due', 'later'].includes(bucketOf(g.due, s.visit))
export const needed = (d: Due) => d.status === 'booster' || d.status === 'catchup'
export type Bucket = 'due' | 'later' | 'info' | 'ok' | 'none'
export const bucketOf = (d: Due, visit: string): Bucket => (needed(d) ? ((d.from ?? visit) > visit ? 'later' : 'due') : (d.status as Bucket))
export function stampOf(d: Due, visit: string): { key: UiKey; tone: string } {
  const b = bucketOf(d, visit)
  if (b === 'due') return d.seasonal ? { key: 'status.season', tone: 'due' } : d.status === 'booster' ? { key: 'status.booster', tone: 'due' } : { key: 'status.catchup', tone: 'catchup' }
  return { key: b === 'later' ? 'status.later' : b === 'info' && d.headline.k === 'head.entry' ? 'status.unsure' : b === 'info' && d.headline.k === 'head.zosterActive' ? 'status.wait' : `status.${b}`, tone: b }
}
const HERE: Record<Verdict, IconName> = { yes: 'check', check: 'alert', order: 'alert', doctor: 'cross' }
/** What can be done here today first, the doctor's last. Presentation only: the verdicts stay as the rules give them. */
const FIRST: Record<Verdict, number> = { yes: 0, check: 1, order: 2, doctor: 3 }
const byHere = (a: GroupResult, b: GroupResult) => FIRST[a.permission.verdict] - FIRST[b.permission.verdict]
const byFrom = (a: { due: Due }, c: { due: Due }) => ((a.due.from ?? '') < (c.due.from ?? '') ? -1 : 1)

/** What today's customer needs to know about the bill in three words. */
export function payLabel(p: Payment, date: string): UiKey {
  const now: Pay = date < REFORM ? p.now : p.later
  return date < REFORM && now === 'order' && p.later === 'covered' ? 'pay.orderLater' : `pay.${now}`
}

/** The status as a word with an icon: "Heute", "ab 8.12.2026", "Angaben fehlen", "Aktuell". */
export function Tag({ d, visit }: { d: Due; visit: string }) {
  const { t } = useText(), b = bucketOf(d, visit), stamp = stampOf(d, visit)
  if (b === 'due') return <span className="tag now">{d.status === 'catchup' && !d.seasonal ? t('status.catchup') : t('plan.today')}</span>
  if (b === 'later') return <span className="tag later"><Icon name="clock" size={16} /><span className="num">{t('pay.from', { date: fmt(d.from!) })}</span></span>
  if (b === 'info') return <span className="tag check"><Icon name="help" size={16} />{t(stamp.key)}</span>
  if (b === 'ok') return <span className="tag ok"><Icon name="check" size={16} />{t('status.ok')}</span>
  return <span className="tag none">{t('status.none')}</span>
}

/** The answer at a glance: how many vaccinations are due today, and which. Stops and open questions are never hidden. */
export function Hero({ s, v }: { s: State; v: View }) {
  const { t, say, short } = useText(), r = v.result!
  const of = (b: Bucket) => r.groups.filter(g => bucketOf(g.due, s.visit) === b)
  const due = of('due'), later = of('later').sort(byFrom), open = of('info'), next = later[0]
  const here = due.filter(g => g.permission.verdict === 'yes' || g.permission.verdict === 'check').length
  return (
    <section className={due.length ? 'hero' : 'hero calm'} aria-live="polite">
      {due.length > 0 ? <>
        <h2>{t('hero.today')}</h2>
        <p className="big"><b className="num">{due.length}</b><span>{t('hero.count', { n: due.length })}</span></p>
        <p className="names">{[...due].sort(byHere).map(g => short(g.group)).join(', ')}</p>
      </> : <>
        <h2 className="calm-title">{t('hero.none')}</h2>
        <p className="names">{next ? t('hero.next', { name: short(next.group), date: fmt(next.due.from!) }) : !open.length && t('hero.allSet')}</p>
      </>}
      <ul className="facts">
        {due.length > 0 && <li><Icon name="check" size={18} />{t('sum.here', { n: here })}</li>}
        {due.length > 0 && later.length > 0 && <li><Icon name="clock" size={18} />{t('sum.later', { n: later.length })}</li>}
        {open.length > 0 && <li className="open"><Icon name="help" size={18} />{t('hero.open', { n: open.length })}</li>}
        {r.stop.map(m => <li key={m.k} className="stop"><Icon name="alert" size={18} />{say(m)}</li>)}
      </ul>
    </section>
  )
}

export function Results({ s, v, dispatch, onFiles }: { s: State; v: View; dispatch: (a: Action) => void; onFiles?: (f: File[]) => void }) {
  const { t, say, short } = useText(), r = v.result!
  const [open, setOpen] = useState<Set<string>>(new Set()), [more, setMore] = useState(false), [waiting, setWaiting] = useState(false), [doctors, setDoctors] = useState(false)
  useEffect(() => { if (s.focus.length) setOpen(new Set([s.focus[0]])) }, [s.focus])
  const toggle = (g: string) => setOpen(o => { const n = new Set(o); if (!n.delete(g)) n.add(g); return n })
  const asked = r.groups.filter(g => s.focus.includes(g.group)), rest = r.groups.filter(g => !s.focus.includes(g.group))
  const of = (b: Bucket) => rest.filter(g => bucketOf(g.due, s.visit) === b).sort(byFrom)
  // everything that only waits for the questions above shares one line
  const depends = of('info').filter(g => g.due.headline.k === 'head.depends'), fold = depends.length > 1 && !waiting
  const others = (g: GroupResult) => waitsForOthers(g, s)
  // pages not in the photos all wait for the same answer: one line instead of one row each
  const pages = of('info').filter(g => g.due.headline.k === 'head.pageMissing'), folded = pages.length > 1
  const doctor = [...of('due'), ...of('later')].filter(g => g.permission.verdict === 'doctor' && !others(g))
  const main = [...asked, ...of('due').sort(byHere), ...of('later').sort(byHere), ...of('info').filter(g => (!fold || !depends.includes(g)) && !(folded && pages.includes(g)))].filter(g => !doctor.includes(g)), ok = of('ok'), none = of('none')
  const extras = r.extras.filter(e => e.due.status !== 'none')
  const row = (g: GroupResult) => <Row key={g.group} g={g} s={s} v={v} open={open.has(g.group)} onToggle={() => toggle(g.group)} dispatch={dispatch} asked={s.focus.includes(g.group)} others={others(g)} />
  return (
    <section className="card results" id="result">
      <header><h2>{t('list.title')}</h2></header>
      <div className="rows">{main.map(row)}</div>
      {folded && (
        <div className="fold waiting pages">
          <Icon name="help" />
          <span><b>{t('scan.missing', { list: pages.map(g => short(g.group)).join(', ') })}</b> {t('scan.missingAsk')}</span>
          <div className="buttons">
            <button type="button" onClick={() => dispatch({ do: 'set', value: { complete: true } })}>{t('scan.noMore')}</button>
            {onFiles && <PickPhotos onFiles={onFiles} className="button"><Icon name="camera" size={18} />{t('scan.add')}</PickPhotos>}
          </div>
        </div>
      )}
      {doctor.length > 0 && (doctors
        ? <div className="doctor-rows">{doctor.map(row)}<button type="button" className="link fewer" onClick={() => setDoctors(false)}>{t('list.hide')}</button></div>
        : <button type="button" className="fold doctor" aria-expanded={false} onClick={() => setDoctors(true)}><Icon name="cross" /><span><b>{t('list.doctor')}<Colon /></b> {doctor.map(g => short(g.group)).join(', ')}</span><Icon name="down" /></button>)}
      {fold && <button type="button" className="fold waiting" aria-expanded={false} onClick={() => setWaiting(true)}><Icon name="help" /><span><b>{say(depends[0].due.headline)}<Colon /></b> {depends.map(g => short(g.group)).join(', ')}</span><Icon name="down" /></button>}
      {ok.length + none.length + extras.length > 0 && (
        <div className="quiet">
          {more ? <>{ok.map(row)}{none.map(row)}<Extras list={extras} s={s} open={open} toggle={toggle} /></> : (
            <button type="button" className="fold" aria-expanded={false} onClick={() => setMore(true)}>
              <span>
                {ok.length > 0 && <span><b>{t('status.ok')}<Colon /></b> {ok.map(g => short(g.group)).join(', ')}</span>}
                {none.length > 0 && <span><b>{t('status.none')}<Colon /></b> {none.map(g => short(g.group)).join(', ')}</span>}
                {extras.length > 0 && <span><b>{t('extras.title')}<Colon /></b> {extras.map(e => short(e.group)).join(', ')}</span>}
              </span>
              <Icon name="down" />
            </button>
          )}
          {more && <button type="button" className="link fewer" onClick={() => setMore(false)}>{t('list.hide')}</button>}
        </div>
      )}
      <p className="law">{t('decides')}</p>
    </section>
  )
}

function Row({ g, s, v, open, onToggle, dispatch, asked, others }: { g: GroupResult; s: State; v: View; open: boolean; onToggle: () => void; dispatch: (a: Action) => void; asked: boolean; others: boolean }) {
  const { t, say, group } = useText()
  const d = g.due, b = bucketOf(d, s.visit), plannable = b === 'due' || b === 'later', verdict = g.permission.verdict
  const tell = !others && (plannable || (asked && b !== 'ok' && b !== 'info') || d.headline.k === 'head.onRequest'), why = verdict === 'doctor' ? g.permission.reasons[0] : undefined
  const skipped = plannable && (verdict === 'yes' || verdict === 'check') && s.skip.includes(g.group)
  // not recommended: a green tick next to "not needed" reads as a contradiction, so the row says "on request"
  const request = b === 'none' && verdict === 'yes'
  const conflict = d.conflicts.length + g.permission.conflicts.length > 0, unsure = g.doubts.length > 0 && stampOf(d, s.visit).key !== 'status.unsure'
  return (
    <article className={`row ${b}${open ? ' is-open' : ''}${skipped ? ' skipped' : ''}`} id={`g-${g.group}`}>
      <button type="button" className="main" aria-expanded={open} aria-controls={`d-${g.group}`} onClick={onToggle}>
        <span className="nm">{group(g.group)}</span>
        <Tag d={d} visit={s.visit} />
        <Icon name="down" />
        <span className="sub">
          {tell && (request ? <span className="here request">{t('here.request')}</span> : <span className={`here ${verdict}`}><Icon name={HERE[verdict]} size={16} />{t(`here.${verdict}`)}</span>)}
          {tell && !why && <span className="pay">{t(payLabel(g.payment, b === 'later' ? d.from! : s.visit))}</span>}
          {tell && why && <span>{say(why)}</span>}
          {others && <span className="flag"><Icon name="help" size={16} />{t('row.others')}</span>}
          {b === 'info' && <span className="miss">{say(d.headline)}</span>}
          {asked && !tell && b !== 'info' && <span>{say(d.headline)}</span>}
          {b === 'ok' && !asked && d.from && <span className="num">{t('list.nextFrom', { date: fmt(d.from) })}</span>}
          {unsure && <span className="flag"><Icon name="help" size={16} />{t('status.unsure')}</span>}
          {conflict && <span className="flag"><Icon name="alert" size={16} />{t('detail.conflict')}</span>}
          {skipped && <span className="flag off">{t('row.skipped')}</span>}
        </span>
      </button>
      {open && <Detail g={g} s={s} v={v} dispatch={dispatch} />}
    </article>
  )
}

function Detail({ g, s, v, dispatch }: { g: GroupResult; s: State; v: View; dispatch: (a: Action) => void }) {
  const { t, say } = useText(), d = g.due, b = bucketOf(d, s.visit)
  const products = (b === 'due' || b === 'later' || d.headline.k === 'head.onRequest' || b === 'info') && d.want ? productsFor(d.want, v.age!) : []
  const used = new Set<string>(), fresh = (list: Cite[]) => uniqueCites(list).filter(c => { const k = JSON.stringify(c); if (used.has(k)) return false; used.add(k); return true })
  const dueCites = fresh(d.cites), hereCites = fresh(g.permission.cites), payCites = fresh(g.payment.cites)
  const canPlan = (b === 'due' || b === 'later') && (g.permission.verdict === 'yes' || g.permission.verdict === 'check'), skipped = s.skip.includes(g.group)
  return (
    <div className="detail" id={`d-${g.group}`}>
      <p className="headline">{say(d.headline)}{(b === 'due' || b === 'later') && d.give && <span className="give"> · {say(d.give)}</span>}</p>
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
      <About group={g.group} shown={[...d.cites, ...g.permission.cites, ...g.payment.cites]} />
      {products.length > 0 && (
        <details className="products"><summary><Icon name="down" size={16} />{t('detail.products')}</summary>
          <ul>{products.map(p => <li key={p.name}><span>{p.name}</span><span className={p.supply ? 'in' : 'out'}>{t(p.supply ? 'detail.supply' : 'detail.noSupply')}</span></li>)}</ul>
          <p className="where">{t('detail.supplyNote', { date: PRODUCT_SOURCE.date })}</p>
        </details>
      )}
      {canPlan && <button type="button" className="skip" onClick={() => dispatch({ do: 'skip', group: g.group })}>{t(skipped ? 'plan.include' : 'plan.exclude')}</button>}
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
  const { t, say, group } = useText()
  if (!list.length) return null
  return (
    <div className="extras">
      <h3>{t('extras.title')}</h3><p className="where">{t('extras.note')}</p>
      {list.map(e => {
        const on = open.has(e.group)
        return (
          <article key={e.group} className={`row ${bucketOf(e.due, s.visit)}${on ? ' is-open' : ''}`}>
            <button type="button" className="main" aria-expanded={on} onClick={() => toggle(e.group)}>
              <span className="nm">{group(e.group)}</span><Tag d={e.due} visit={s.visit} /><Icon name="down" />
              <span className="sub"><span>{say(e.due.headline)}</span></span>
            </button>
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
