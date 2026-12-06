import { useState } from 'react'
import { FACT, FACTS, type ExtraId, type GroupId } from '../engine/index.ts'
import type { FactGroup } from '../engine/facts.ts'
import type { MsgKey } from '../i18n/engine.ts'
import type { UiKey } from '../i18n/ui.ts'
import type { Action, State, View } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { Source } from './Source.tsx'
import { immuneSaid, questionRows, safetyAsks, type AskGroup } from './approve.ts'

/** The sentence in the vaccination plan behind each safety question. */
const RULE = { acute: 'acute', allergy: 'anaphylaxis', bleeding: 'bleeding' } as const
/** Questions asked one by one at the counter, with a hint where the answer needs one. */
const OWN_ASK: Record<string, [UiKey, UiKey?]> = { ticks: ['ask.ticks', 'ask.ticksHint'], chickenpox: ['ask.chickenpox'], tetanusSaid: ['ask.tetanusSaid', 'ask.tetanusSaidHint'] }
type Ask = AskGroup
const label = (id: string, option?: string) => ({ k: (option ? `fact.${id}.${option}` : `fact.${id}`) as MsgKey })
/** An answer as words: a stage where the illness has one, otherwise the illness itself. */
const says = (id: string, v?: string) => (v && FACT[id].options.some(o => o.id === v) ? label(id, v) : label(id))

export function Questions({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t, say, short } = useText(), r = v.result!, [split, setSplit] = useState(false)
  const open = new Map(r.questions.map(q => [q.fact, q]))
  const changed = (ids: string[]) => { const set = new Set<GroupId | ExtraId>(); for (const id of ids) { const q = open.get(id); q?.changes.forEach(g => set.add(g)); if (!q?.changes.length) q?.extras.forEach(g => set.add(g)) } return [...set] }
  // long lists of vaccines are noise: three names and the rest as a number
  const effect = (ids: string[]) => { const names = changed(ids).map(short); return names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', ') }
  const { rows, own, asking, left } = questionRows(s, v)
  // most people have none of it: one question first, the single ones only after "yes"
  const gate = !split && asking.length > 1 && !s.openGroups.length && !rows.some(x => x.chosen.length || x.allNo)
  const healthy = !split && !gate && !asking.length && rows.filter(x => x.allNo).length > 1 && !s.openGroups.length && !rows.some(x => x.chosen.length)
  return (
    <section className="card questions">
      <header><h2>{t('ask.title')}</h2>{left > 0 && <span className="count num">{t('ask.open', { n: gate ? 1 + own.filter(id => s.facts[id] === undefined).length : left })}</span>}</header>
      {gate ? (
        <div className="q gate">
          <p>{t('ask.gate')}<small>{t(v.sex !== 'm' && v.age! >= 16 && v.age! <= 55 ? 'ask.gateHintF' : 'ask.gateHint')}</small><small className="effect">{t('ask.changes', { list: effect(asking.flatMap(x => x.waiting.map(f => f.id))) })}</small></p>
          <span className="yesno">
            <button type="button" onClick={() => dispatch({ do: 'allNo' })}>{t('ask.gateNo')}</button>
            <button type="button" onClick={() => setSplit(true)}>{t('ask.gateYes')}</button>
          </span>
        </div>
      ) : healthy ? (
        <div className="q done">
          <p>{t('ask.gateDone')}</p>
          <span className="answer">{t('no')}<button type="button" className="link" onClick={() => setSplit(true)}>{t('ask.change')}</button></span>
        </div>
      ) : rows.map(x => (x.isOpen ? <Open key={x.group} group={x.group} facts={x.facts} s={s} dispatch={dispatch} /> : x.chosen.length || x.allNo ? (
        <div key={x.group} className={`q done${x.heard.length || x.rest.length ? ' heard' : ''}`}>
          <p>{x.allNo ? t(`ask.${x.group}`) : x.chosen.map(f => say(says(f.id, s.facts[f.id]))).join(' · ')}{x.heard.length > 0 ? <small className="from-customer">{t('ask.fromCustomer')}</small> : x.rest.length > 0 && <small className="from-customer">{t('ask.restOpen', { list: x.rest.map(id => say(label(id))).slice(0, 3).join(', ') + (x.rest.length > 3 ? ' …' : '') })}</small>}</p>
          <span className="answer">{x.allNo && t('no')}{(x.heard.length > 0 || x.rest.length > 0) && <button type="button" className="confirm" onClick={() => dispatch({ do: 'confirm', ids: x.heard, rest: x.rest })}><Icon name="check" size={16} />{t(x.heard.length ? 'ask.confirm' : 'ask.nothingElse')}</button>}<button type="button" className="link" onClick={() => dispatch({ do: 'set', value: { openGroups: [...s.openGroups, x.group] } })}>{t('ask.change')}</button></span>
        </div>
      ) : x.waiting.length ? (
        <div key={x.group} className="q">
          <p>{t(`ask.${x.group}`)}<small>{hint(x.group, v, t)}</small><small className="effect">{t('ask.changes', { list: effect(x.waiting.map(f => f.id)) })}</small></p>
          <span className="yesno">
            <button type="button" onClick={() => dispatch({ do: 'group', group: x.group, answer: 'no' })}>{t('no')}</button>
            <button type="button" onClick={() => dispatch({ do: 'group', group: x.group, answer: 'yes' })}>{t('yes')}</button>
          </span>
        </div>
      ) : null))}
      {!gate && asking.length > 1 && <button type="button" className="all-no" onClick={() => dispatch({ do: 'allNo' })}>{t('ask.allNo')}</button>}
      {own.map(id => {
        const yes = 'yes', no = id === 'chickenpox' ? 'never' : 'no', a = s.facts[id], what = effect([id]), [ask, tip] = OWN_ASK[id]
        return (
          <div key={id} className={a === undefined ? 'q' : 'q done'}>
            <p>{t(ask)}{a === undefined && tip && <small>{t(tip)}</small>}{a === undefined && what && <small className="effect">{t('ask.changes', { list: what })}</small>}</p>
            <span className="yesno">
              <button type="button" aria-pressed={a === no} onClick={() => dispatch({ do: 'facts', value: { [id]: no } })}>{t('no')}</button>
              <button type="button" aria-pressed={a === yes} onClick={() => dispatch({ do: 'facts', value: { [id]: yes } })}>{t('yes')}</button>
            </span>
          </div>
        )
      })}
      {!left && !s.openGroups.length && <p className="fine"><Icon name="check" size={18} />{t('ask.done')}</p>}
    </section>
  )
}
const hint = (g: Ask, v: View, t: ReturnType<typeof useText>['t']) => (g === 'life' ? t(v.sex !== 'm' && v.age! >= 16 && v.age! <= 55 ? 'ask.lifeHintF' : 'ask.lifeHint') : t(`ask.${g}Hint`))

function Open({ group, facts, s, dispatch }: { group: FactGroup; facts: typeof FACTS; s: State; dispatch: (a: Action) => void }) {
  const { t, say } = useText()
  const staged = (id: string) => s.facts[id] === undefined || s.facts[id] === 'unknown' // named, but the stage is open
  const [shown, show] = useState<string | undefined>(() => facts.find(f => s.expand.includes(f.id) && staged(f.id))?.id)
  const pick = (id: string, option: string, next = facts.find(f => f.id !== id && s.expand.includes(f.id) && staged(f.id))?.id) => {
    const value: State['facts'] = { [id]: option }
    for (const f of facts) if (f.id !== id && s.facts[f.id] === undefined && !s.expand.includes(f.id)) value[f.id] = 'no'
    dispatch({ do: 'facts', value }); show(next)
  }
  const tap = (f: (typeof FACTS)[number], on: boolean) => {
    if (on) { dispatch({ do: 'facts', value: { [f.id]: 'no' } }); if (shown === f.id) show(undefined) }
    else if (f.options.length === 1) pick(f.id, f.options[0].id)
    else if (f.options.some(o => o.id === 'unknown')) pick(f.id, 'unknown', f.id) // counts at once, the stage refines it
    else show(shown === f.id ? undefined : f.id)
  }
  const none = facts.every(f => s.facts[f.id] === undefined || s.facts[f.id] === 'no')
  return (
    <div className="q open">
      <p>{t(`ask.${group as Ask}`)}<small>{t('ask.pick')}</small></p>
      <div className="chips">
        {facts.map(f => {
          const a = s.facts[f.id], on = !!a && a !== 'no'
          return <button key={f.id} type="button" className="chip" aria-pressed={on} aria-expanded={f.options.length > 1 ? shown === f.id : undefined}
            onClick={() => tap(f, on)}>
            {on && <Icon name="check" size={16} />}{say(on ? says(f.id, a) : label(f.id))}</button>
        })}
      </div>
      {shown && FACT[shown].options.length > 1 && (
        <div className="stages" role="group" aria-label={t('ask.stage')}>
          <b>{say(label(shown))}<Colon /> {t('ask.stage')}</b>
          {FACT[shown].options.map(o => <button key={o.id} type="button" aria-pressed={s.facts[shown] === o.id} onClick={() => pick(shown, o.id)}>{say(label(shown, o.id))}</button>)}
          {s.expand.includes(shown) && <button type="button" aria-pressed={s.facts[shown] === 'no'} onClick={() => pick(shown, 'no')}>{t('ask.none')}</button>}
        </div>
      )}
      <span className="yesno">
        {none && <button type="button" onClick={() => dispatch({ do: 'group', group, answer: 'no' })}>{t('no')}</button>}
        {!none && <button type="button" className="ready" onClick={() => dispatch({ do: 'set', value: { openGroups: s.openGroups.filter(g => g !== group) } })}>{t('ask.ready')}</button>}
      </span>
    </div>
  )
}

/** What the pharmacist asks before the injection: also what the profile already said, because it is asked again at the counter. */
export function Safety({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t, say } = useText(), r = v.result!, ask = safetyAsks(s, v), immune = immuneSaid(s, v)
  const [stages, setStages] = useState(false), pregnant = !!s.facts.pregnancy && s.facts.pregnancy !== 'no'
  const yesNo = (id: string) => (['no', 'yes'] as const).map(a => <button key={a} type="button" aria-pressed={s.facts[id] === a} onClick={() => dispatch({ do: 'facts', value: { [id]: a } })}>{t(a)}</button>)
  return (
    <section className="card safety">
      <header><h2>{t('safety.title')}</h2></header>
      {ask.map(id => id === 'immune' ? (
        <div key={id} className="q slim">
          <p>{t('safety.immune')}</p>
          <span className="yesno">
            <button type="button" aria-pressed={immune === 'no'} onClick={() => dispatch({ do: 'group', group: 'immune', answer: 'no' })}>{t('no')}</button>
            <button type="button" aria-pressed={immune === 'yes'} onClick={() => immune !== 'yes' && dispatch({ do: 'group', group: 'immune', answer: 'yes' })}>{t('yes')}</button>
          </span>
          {immune === 'yes' && <div className="warn"><Icon name="alert" size={18} /><span>{t('safety.immuneTip')}<Source cite={{ id: 'liveImmuno' }} inline />{s.openGroups.includes('immune') && ` ${t('safety.immunePick')}`}</span></div>}
        </div>
      ) : id === 'pregnancy' ? (
        <div key={id} className="q slim">
          <p>{t('safety.pregnancy')}</p>
          <span className="yesno">
            <button type="button" aria-pressed={s.facts.pregnancy === 'no'} onClick={() => { setStages(false); dispatch({ do: 'facts', value: { pregnancy: 'no' } }) }}>{t('no')}</button>
            <button type="button" aria-pressed={pregnant || stages} onClick={() => setStages(true)}>{t('yes')}</button>
          </span>
          {(pregnant || stages) && (
            <div className="stages" role="group" aria-label={t('ask.stage')}>
              {FACT.pregnancy.options.map(o => <button key={o.id} type="button" aria-pressed={s.facts.pregnancy === o.id} onClick={() => dispatch({ do: 'facts', value: { pregnancy: o.id } })}>{say(label('pregnancy', o.id))}</button>)}
            </div>
          )}
          {pregnant && <div className="warn"><Icon name="alert" size={18} /><span>{t('safety.pregnancyTip')}<Source cite={{ id: 'pregnancyInactive' }} inline /><Source cite={{ id: 'livePregnancy' }} inline /></span></div>}
        </div>
      ) : (
        <div key={id} className="q slim">
          <p>{t(`safety.${id}` as 'safety.acute')}</p>
          <span className="yesno">{yesNo(id)}</span>
          {s.facts[id] === 'yes' && id === 'bleeding' && <div className="warn"><Icon name="alert" size={18} /><span>{t('safety.bleedingTip')}<Source cite={{ id: RULE.bleeding }} inline /></span></div>}
          {s.facts[id] === 'yes' && (id === 'acute' || id === 'allergy') && <div className="warn"><Icon name="alert" size={18} /><span>{r.stop.filter(m => m.k === `stop.${id}`).map(say).join(' ')}<Source cite={{ id: RULE[id] }} inline /></span></div>}
        </div>
      ))}
    </section>
  )
}
