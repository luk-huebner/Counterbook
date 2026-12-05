import { useEffect, useState } from 'react'
import type { Action, Photo, State, View } from './state.ts'
import type { Status } from './net.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { PickPhotos, Strip } from './Photo.tsx'
import { PersonCard } from './Person.tsx'
import { Questions, Safety } from './Questions.tsx'
import { Entries, Look } from './Entries.tsx'
import { Results, bucketOf } from './Results.tsx'
import { PlanBox, usePlan } from './Plan.tsx'
import { HandDialog } from './Handout.tsx'
import { AskBox, Understood } from './Ask.tsx'
import { fmt } from '../engine/dates.ts'

/** On a phone the result sits below the questions. This bar shows the count and leads there. */
function Jump({ s, v }: { s: State; v: View }) {
  const { t } = useText(), [seen, setSeen] = useState(false), count = (b: string) => v.result!.groups.filter(g => bucketOf(g.due, s.visit) === b).length, open = count('info')
  useEffect(() => {
    const look = () => setSeen((document.getElementById('result')?.getBoundingClientRect().top ?? 0) < innerHeight * 0.7)
    look()
    addEventListener('scroll', look, { passive: true })
    return () => removeEventListener('scroll', look)
  }, [v])
  return (
    <button type="button" className="jump" hidden={seen} onClick={() => document.getElementById('result')?.scrollIntoView({ behavior: 'smooth' })}>
      <span><b>{t('sum.due', { n: count('due') })}</b>{open > 0 && <> · {t('sum.info', { n: open })}</>}</span><span>{t('result.title')}<Icon name="down" size={18} /></span>
    </button>
  )
}

export function Sheet({ s, v, dispatch, net, onFiles, onRetry }: { s: State; v: View; dispatch: (a: Action) => void; net?: Status | 'key' | 'offline'; onFiles: (f: File[]) => void; onRetry: (p: Photo) => void }) {
  const { t } = useText(), { plan, setId } = usePlan(v), [hand, setHand] = useState(false), r = v.reading
  return (
    <main className="sheet">
      <div className="left">
        {s.photos.length > 0 && <Strip photos={s.photos} onAdd={onFiles} onDrop={id => dispatch({ do: 'drop', id })} onRetry={onRetry} busy={v.busy} startedAt={s.startedAt} seconds={s.seconds} entries={r?.entries.length ?? 0} />}
        {r?.empty.filter(n => !r.blurred.includes(n)).map(n => <p key={`e${n}`} className="warn"><Icon name="alert" size={18} /><span><b>{t('scan.photo', { n: n + 1 })}<Colon /></b> {t('scan.empty')}</span></p>)}
        {r?.blurred.map(n => <p key={`b${n}`} className="warn"><Icon name="alert" size={18} /><span>{t('scan.blurred', { n: n + 1 })}</span></p>)}
        {r?.loose.filter(n => !r.blurred.includes(n)).map(n => <p key={`l${n}`} className="warn"><Icon name="alert" size={18} /><span>{t('scan.loose', { n: n + 1 })}</span></p>)}
        {(!v.busy || v.reading) && <PersonCard s={s} v={v} dispatch={dispatch} />}
        {!v.busy && v.missing.length > 0 && s.photos.length > 0 && (
          <section className="card gap">
            <p><b>{t('scan.missing', { list: v.missing.map(x => t(`section.${x}`)).join('; ') })}</b> {t('scan.missingAsk')}</p>
            <div className="buttons"><button type="button" onClick={() => dispatch({ do: 'set', value: { complete: true } })}>{t('scan.noMore')}</button><PickPhotos onFiles={onFiles} camera className="button"><Icon name="camera" size={18} />{t('scan.add')}</PickPhotos></div>
          </section>
        )}
        {!v.busy && <Look s={s} v={v} dispatch={dispatch} />}
        {v.result && !v.busy && <>
          <div className="reask"><AskBox s={s} dispatch={dispatch} /><Understood s={s} /></div>
          <Questions s={s} v={v} dispatch={dispatch} />
          <Safety s={s} v={v} dispatch={dispatch} />
        </>}
        {(!v.busy || v.rows.length > 0) && <Entries s={s} v={v} dispatch={dispatch} />}
      </div>
      <div className="right">
        {!v.birth && !v.busy && <><Understood s={s} /><p className="warn big-warn"><Icon name="alert" /><span>{t('person.needBirth')}</span></p></>}
        {v.busy && !v.result && <p className="wait"><span className="spinner" /></p>}
        {v.birth && !v.birthSure && <p className="warn big-warn"><Icon name="alert" /><span><b>{t('person.birth')} {fmt(v.birth)}<Colon /></b> {t('person.check')}</span></p>}
        {v.result && <>
          <Results s={s} v={v} dispatch={dispatch} />
          <PlanBox s={s} v={v} plan={plan} onPlan={setId} dispatch={dispatch} />
          <div className="finish"><button type="button" className="primary" onClick={() => setHand(true)}><Icon name="qr" />{t('hand.button')}</button><p className="where">{t('decides')}</p></div>
        </>}
      </div>
      {v.result && !v.busy && <Jump s={s} v={v} />}
      {hand && <HandDialog s={s} v={v} plan={plan} lan={typeof net === 'object' ? net.lan : []} access={typeof net === 'object' ? net.key : ''} onClose={() => setHand(false)} />}
    </main>
  )
}
