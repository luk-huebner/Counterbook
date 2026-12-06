import { useState } from 'react'
import type { Action, Photo, State, View } from './state.ts'
import type { Status } from './net.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { PickPhotos, Strip } from './Photo.tsx'
import { PersonCard } from './Person.tsx'
import { Questions, Safety } from './Questions.tsx'
import { AddHere, Entries, Look } from './Entries.tsx'
import { Hero, Results, bucketOf } from './Results.tsx'
import { Bill, PlanBox, usePlan } from './Plan.tsx'
import { HandDialog } from './Handout.tsx'
import { AskBox, Understood } from './Ask.tsx'
import { CounterBoard } from './Charts.tsx'
import { Approve } from './Approve.tsx'
import { checkedOn, checksBeforeInjection, hasFlaggedPages } from './approve.ts'
import { Story } from './Story.tsx'
import { Travel } from './Travel.tsx'
import { Sources } from './Source.tsx'
import { fmt } from '../engine/dates.ts'

/**
 * One consultation. On a computer: the person and the questions on the left, the answer on the right.
 * On a phone one column, in the order the counter needs it: person, answer, what to check, questions, list, plan, code.
 */
export function Sheet({ s, v, dispatch, net, onFiles, onRetry }: { s: State; v: View; dispatch: (a: Action) => void; net?: Status | 'key' | 'offline'; onFiles: (f: File[]) => void; onRetry: (p: Photo) => void }) {
  const { t, short } = useText(), { plan, setId } = usePlan(v), [hand, setHand] = useState<string>(), r = v.reading
  // under 16 the pharmacy does not vaccinate, and the rules here are written for adults: no statuses, no plan, only the history
  const child = !!v.result && v.result.age < 16
  const safety = !child && v.result && !v.busy && checksBeforeInjection(s, v)
  const checked = checkedOn(s, v, plan)
  const readPhotos = s.photos.flatMap((p, i) => p.raw ? [i + 1] : [])
  const gap = !v.busy && v.missing.length > 0 && s.photos.length > 0
  // no basic series in this booklet: is there another one, from childhood perhaps? Asked before the verdict is shown
  const primary = v.result && !child && !v.busy && !gap && s.record === 'booklet' && !s.complete ? v.result.groups.filter(g => g.due.primary && ['due', 'later'].includes(bucketOf(g.due, s.visit))) : []
  // entries read on the customer's phone from booklet photos that do not count yet
  const openBook = v.rows.filter(x => x.dose.photo !== undefined && x.dose.reported && !x.dose.excluded && !x.dose.unsure && x.dose.dates.length === 1 && x.dose.antigens.length > 0)
  return (
    <main className="sheet">
      <div className="left">
        {s.photos.length > 0 && <Strip photos={s.photos} onAdd={onFiles} onDrop={id => dispatch({ do: 'drop', id })} onRetry={onRetry} busy={v.busy} startedAt={s.startedAt} seconds={s.seconds} entries={r?.entries.length ?? 0}>{!v.busy && <AddHere s={s} v={v} dispatch={dispatch} />}</Strip>}
        {(r && hasFlaggedPages(r)) ? (
          <div className="scan-warns">
            {r.empty.filter(n => !r.blurred.includes(n)).map(n => <p key={`e${n}`} className="warn"><Icon name="alert" size={18} /><span><b>{t('scan.photo', { n: readPhotos[n] })}<Colon /></b> {t('scan.empty')}</span></p>)}
            {r.blurred.map(n => <p key={`b${n}`} className="warn"><Icon name="alert" size={18} /><span>{t('scan.blurred', { n: readPhotos[n] })}</span></p>)}
            {r.loose.filter(n => !r.blurred.includes(n)).map(n => <p key={`l${n}`} className="warn"><Icon name="alert" size={18} /><span>{t('scan.loose', { n: readPhotos[n] })}</span></p>)}
            {!v.busy && <label className="tick">
              <input type="checkbox" checked={s.scansOk} onChange={e => dispatch({ do: 'set', value: { scansOk: e.target.checked } })} />
              {t('scan.checked')}
            </label>}
          </div>
        ) : null}
        {s.intake && <p className="intake-note"><Icon name="qr" size={20} /><span>{t('intake.note')}{(s.person.firstName || s.person.name) && ` ${t('intake.name')}`}{s.added.some(d => d.from === 'phone' && !d.photo) && ` ${t('intake.doses', { n: s.added.filter(d => d.from === 'phone' && !d.photo).length })}`}{s.added.some(d => d.proof) && ` ${t('intake.proof', { n: s.added.filter(d => d.proof).length })}`}{s.added.some(d => d.photo) && ` ${t('intake.book', { n: s.added.filter(d => d.photo).length })}`}{s.trip && s.trip !== 'no' && (s.trip.country || s.trip.where) && ` ${t('intake.trip')}`}</span>
          {/* after comparing with the booklet or its photos, one tap instead of one per entry */}
          {openBook.length > 1 && <button type="button" className="link" onClick={() => { for (const r of openBook) dispatch({ do: 'edit', id: r.id, value: { reported: false, confirmed: true } }) }}>{t('intake.bookAll', { n: openBook.length })}</button>}
        </p>}
        {(!v.busy || v.reading) && <PersonCard s={s} v={v} dispatch={dispatch} />}
        {gap && (
          <section className="card gap">
            <p><b>{t('scan.missing', { list: v.missing.map(x => t(`section.${x}`)).join('; ') })}</b> {t('scan.missingAsk')}</p>
            <div className="buttons"><button type="button" onClick={() => dispatch({ do: 'set', value: { complete: true } })}>{t('scan.noMore')}</button><PickPhotos onFiles={onFiles} className="button"><Icon name="camera" size={18} />{t('scan.add')}</PickPhotos></div>
          </section>
        )}
        {primary.length > 0 && (
          <section className="card gap others">
            <p><b>{t('scan.others', { list: primary.map(g => short(g.group)).join(', ') })}</b></p>
            <div className="buttons"><button type="button" onClick={() => dispatch({ do: 'set', value: { complete: true } })}>{t('scan.noMore')}</button><PickPhotos onFiles={onFiles} className="button"><Icon name="camera" size={18} />{t('scan.addOther')}</PickPhotos></div>
          </section>
        )}
        {!v.busy && <Look s={s} v={v} dispatch={dispatch} />}
        {v.result && !v.busy && !child && <Questions s={s} v={v} dispatch={dispatch} />}
        {v.result && !v.busy && !child && <Travel s={s} v={v} dispatch={dispatch} />}
        {safety && <Safety s={s} v={v} dispatch={dispatch} />}
        {v.result && !v.busy && <section className="card reask"><h2>{t('start.ask')}</h2><AskBox s={s} dispatch={dispatch} /><Understood s={s} /></section>}
        {(!v.busy || v.rows.length > 0) && <Entries s={s} v={v} dispatch={dispatch} />}
      </div>
      <div className="right">
        {!v.birth && !v.busy && <div className="need-birth"><Understood s={s} /><p className="warn big-warn"><Icon name="alert" /><span>{t('person.needBirth')}</span></p></div>}
        {v.busy && !v.result && <p className="wait"><span className="spinner" /></p>}
        {v.birth && !v.birthSure && <p className="warn big-warn birth-unsure"><Icon name="alert" /><span><b>{t('person.birth')} {fmt(v.birth)}<Colon /></b> {t('person.check')}</span></p>}
        {v.result && child && <>
          <section className="hero calm child" aria-live="polite">
            <h2 className="calm-title">{t('hero.child')}</h2>
            <p className="names">{t('hero.childNote')}</p>
            <Sources inline list={[{ id: 'under16' }]} />
          </section>
          {!v.busy && <Story s={s} v={v} />}
        </>}
        {v.result && !child && <>
          <Hero s={s} v={v} />
          {s.intake && !v.busy && <CounterBoard s={s} v={v} />}
          <Results s={s} v={v} dispatch={dispatch} onFiles={onFiles} />
          {!v.busy && <Story s={s} v={v} />}
          <div className="side">
            <PlanBox s={s} v={v} plan={plan} onPlan={setId} dispatch={dispatch} />
            <Bill s={s} v={v} plan={plan} />
            {!v.busy && <Approve s={s} v={v} plan={plan} dispatch={dispatch} />}
            <section className="card qr-card">
              <Icon name="qr" size={44} />
              <div><h2>{t('hand.home')}</h2><p>{t('hand.homeHint')}</p></div>
              <button type="button" className="primary" disabled={!checked} onClick={() => setHand(s.approved)}>{t('hand.show')}</button>
            </section>
          </div>
        </>}
      </div>
      {checked && hand && hand === s.approved && <HandDialog s={s} v={v} plan={plan} checked={checked} lan={typeof net === 'object' ? net.lan : []} access={typeof net === 'object' ? net.key : ''} onClose={() => setHand(undefined)} />}
    </main>
  )
}
