import { useEffect, useMemo, useRef, useState } from 'react'
import QR from 'qrcode'
import { analyse, applies, CANTONS, FACT, FACTS, GROUPS, type Canton, type Facts, type GroupId, type GroupResult } from '../engine/index.ts'
import type { Fact } from '../engine/facts.ts'
import type { MsgKey } from '../i18n/engine.ts'
import { OWN, TODAY } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { CantonSelect } from './Person.tsx'
import { Tag, bucketOf, payLabel } from './Results.tsx'
import { packIntake, personFor } from './intake.ts'
import { loadDiary, loadDraft, merge, saveDiary } from './diary.ts'
import { shareLink } from './net.ts'
import { Sources } from './Source.tsx'

const ORDER = ['immune', 'heart', 'lung', 'organs', 'life'] as const
type Step = 'want' | 'age' | 'sex' | 'canton' | 'gate' | 'facts' | 'ticks' | 'chickenpox' | 'allergy' | 'result'
interface Answers { want: GroupId[]; age?: number; sex?: 'f' | 'm' | 'none'; canton: Canton; gate?: 'yes' | 'no'; chosen: Facts; ticks?: string; chickenpox?: string; allergy?: string }
const sexOf = (a: Answers) => (a.sex === 'f' || a.sex === 'm' ? a.sex : undefined)
const label = (id: string, option?: string) => ({ k: (option ? `fact.${id}.${option}` : `fact.${id}`) as MsgKey })

/** Only the questions that matter for this person, one per screen. */
function stepsFor(a: Answers): Step[] {
  const own = (id: string) => a.age !== undefined && applies(FACT[id], a.age, sexOf(a))
  return ['want', 'age', 'sex', 'canton', 'gate', ...(a.gate === 'yes' ? ['facts' as const] : []), ...(own('ticks') ? ['ticks' as const] : []), ...(own('chickenpox') ? ['chickenpox' as const] : []), 'allergy', 'result']
}
/** What the customer did not tick counts as "no", as at the counter. */
function factsFor(a: Answers): Facts {
  const facts: Facts = {}
  for (const f of FACTS) if (f.group !== 'safety' && !OWN.includes(f.id) && applies(f, a.age!, sexOf(a))) facts[f.id] = a.gate === 'yes' ? a.chosen[f.id] ?? 'no' : 'no'
  if (a.ticks) facts.ticks = a.ticks
  if (a.chickenpox === 'yes' || a.chickenpox === 'never') facts.chickenpox = a.chickenpox
  if (a.allergy) facts.allergy = a.allergy
  return facts
}

/** Pharmacies vaccinate from 16: the cantons' table and, for the insurance, the KLV. Younger people go to the doctor. */
const MIN_AGE = 16

// The answers stay in this tab while the person looks at the map or at "Meine Impfungen", and go when the tab is closed.
const KEY = 'counterbook-check'
interface Saved { a: Answers; step: Step }
function loadSaved(): Saved | undefined {
  try {
    const x = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Saved | null
    const a = x?.a
    if (!a || !Array.isArray(a.want) || !a.chosen || typeof a.chosen !== 'object' || !CANTONS.includes(a.canton) || (a.age !== undefined && a.age < MIN_AGE) || !stepsFor(a).includes(x.step)) return undefined
    return x
  } catch { return undefined }
}
const keep = (x?: Saved) => { try { if (x) sessionStorage.setItem(KEY, JSON.stringify(x)); else sessionStorage.removeItem(KEY) } catch { /* private mode */ } }
export const forgetCheck = () => keep()
/** The finished check of this tab, so that "Meine Impfungen" can show it before the person decides to keep it. */
export function checkedProfile() {
  const x = loadSaved()
  return x?.step === 'result' && x.a.age !== undefined ? { age: x.a.age, sex: sexOf(x.a), canton: x.a.canton, facts: factsFor(x.a) } : undefined
}

export function Check({ pharmacy, lan, access }: { pharmacy: Canton; lan: string[]; access: string }) {
  const { t } = useText(), fresh = (): Answers => ({ want: [], chosen: {}, canton: pharmacy })
  const [a, setA] = useState<Answers>(() => loadSaved()?.a ?? fresh()), [step, setStep] = useState<Step>(() => loadSaved()?.step ?? 'want')
  useEffect(() => keep({ a, step }), [a, step])
  const steps = stepsFor(a), i = steps.indexOf(step), asked = steps.length - 1
  const to = (s: Step) => { setStep(s); scrollTo(0, 0) }
  /** Takes the answer and goes on; the list of questions may change with it. */
  const answer = (x: Partial<Answers>) => { const n = { ...a, ...x }, list = stepsFor(n); setA(n); to(list[list.indexOf(step) + 1] ?? 'result') }
  return (
    <main className="check-page">
      {step !== 'result' && (
        <div className="check-top">
          <button type="button" className="round" aria-label={t('back')} disabled={i === 0} onClick={() => to(steps[i - 1])}><Icon name="back" /></button>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={asked} aria-valuenow={i + 1} aria-label={t('check.step', { i: i + 1, n: asked })}><span style={{ width: `${((i + 1) / asked) * 100}%` }} /></div>
          <span className="num step">{t('check.step', { i: i + 1, n: asked })}</span>
        </div>
      )}
      {step === 'want' && <Want a={a} onDone={want => answer({ want })} />}
      {step === 'age' && <Age a={a} onDone={age => answer({ age })} />}
      {step === 'sex' && <Ask q={t('check.sex')} hint={t('check.sexHint')} options={[['f', t('check.f')], ['m', t('check.m')], ['none', t('check.sexNone')]]} value={a.sex} onPick={sex => answer({ sex: sex as Answers['sex'] })} />}
      {step === 'canton' && (
        <section className="q-screen">
          <h1>{t('check.canton')}</h1><p className="hint">{t('check.cantonHint')}</p>
          <CantonSelect value={a.canton} label={t('check.canton')} onChange={c => c && setA({ ...a, canton: c })} />
          <button type="button" className="primary go-on" onClick={() => answer({})}>{t('start.go')}</button>
        </section>
      )}
      {step === 'gate' && <Ask q={t('ask.gate')} hint={t(sexOf(a) !== 'm' && a.age! >= 16 && a.age! <= 55 ? 'ask.gateHintF' : 'ask.gateHint')} options={[['no', t('ask.gateNo')], ['yes', t('ask.gateYes')]]} value={a.gate} onPick={gate => answer({ gate: gate as 'yes' | 'no' })} />}
      {step === 'facts' && <Pick a={a} onDone={chosen => answer({ chosen })} />}
      {step === 'ticks' && <Ask q={t('ask.ticks')} hint={t('ask.ticksHint')} options={[['no', t('no')], ['yes', t('yes')]]} value={a.ticks} onPick={ticks => answer({ ticks })} />}
      {step === 'chickenpox' && <Ask q={t('ask.chickenpox')} options={[['yes', t('yes')], ['never', t('no')], ['unknown', t('check.unsure')]]} value={a.chickenpox} onPick={chickenpox => answer({ chickenpox })} />}
      {step === 'allergy' && <Ask q={t('safety.allergy')} options={[['no', t('no')], ['yes', t('yes')]]} value={a.allergy} onPick={allergy => answer({ allergy })} />}
      {step === 'result' && <Result a={a} lan={lan} access={access} onAgain={() => { setA(fresh()); to('want') }} />}
      {step !== 'result' && <p className="where private"><Icon name="check" size={16} />{t('check.private')}</p>}
    </main>
  )
}

function Ask({ q, hint, options, value, onPick }: { q: string; hint?: string; options: [string, string][]; value?: string; onPick: (v: string) => void }) {
  return (
    <section className="q-screen">
      <h1>{q}</h1>{hint && <p className="hint">{hint}</p>}
      <div className={options.length === 2 ? 'two' : 'two three'}>{options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)}>{text}</button>)}</div>
    </section>
  )
}

function Want({ a, onDone }: { a: Answers; onDone: (w: GroupId[]) => void }) {
  const { t, group } = useText(), [want, setWant] = useState(a.want)
  return (
    <section className="q-screen">
      <h1>{t('check.want')}</h1><p className="hint">{t('check.wantHint')}</p>
      <div className="chips big-chips">{GROUPS.map(g => <button key={g} type="button" className="chip" aria-pressed={want.includes(g)} onClick={() => setWant(w => (w.includes(g) ? w.filter(x => x !== g) : [...w, g]))}>{want.includes(g) && <Icon name="check" size={18} />}{group(g)}</button>)}</div>
      <button type="button" className="primary go-on" onClick={() => onDone(want)}>{t('start.go')}</button>
    </section>
  )
}

function Age({ a, onDone }: { a: Answers; onDone: (n: number) => void }) {
  const { t } = useText(), [text, setText] = useState(a.age === undefined ? '' : String(a.age)), [tried, setTried] = useState(false), ref = useRef<HTMLInputElement>(null)
  const n = Number(text), number = /^\d{1,3}$/.test(text) && n >= 1 && n <= 110
  // "1" may still become "18": a single digit is only refused once the person goes on
  const young = number && n < MIN_AGE, refuse = young && (tried || text.length > 1)
  useEffect(() => { ref.current?.focus() }, [])
  return (
    <form className="q-screen" onSubmit={e => { e.preventDefault(); if (young) setTried(true); else if (number) onDone(n) }}>
      <h1><label htmlFor="age">{t('check.age')}</label></h1><p className="hint">{t('check.ageHint')}</p>
      <div className="age-in"><input id="age" ref={ref} className="num" inputMode="numeric" autoComplete="off" maxLength={3} value={text} aria-invalid={refuse || undefined} aria-describedby={refuse ? 'young' : undefined} onChange={e => { setText(e.target.value.replace(/\D/g, '')); setTried(false) }} /><span>{t('check.years')}</span></div>
      {refuse && <div id="young" className="warn young" role="alert"><Icon name="alert" size={18} /><div><p>{t('check.under16')}</p><Sources inline list={[{ id: 'under16' }]} /></div></div>}
      <button type="submit" className="primary go-on" disabled={!number || refuse}>{t('start.go')}</button>
    </form>
  )
}

/** Illnesses and situations as buttons, grouped like the pharmacist's questions. */
function Pick({ a, onDone }: { a: Answers; onDone: (f: Facts) => void }) {
  const { t, say } = useText(), [chosen, setChosen] = useState<Facts>(a.chosen), [stage, setStage] = useState<string>()
  const sex = sexOf(a)
  const tap = (f: Fact) => {
    if (chosen[f.id]) { const { [f.id]: _, ...rest } = chosen; setChosen(rest); if (stage === f.id) setStage(undefined); return }
    if (f.options.length === 1) setChosen({ ...chosen, [f.id]: f.options[0].id })
    else if (f.options.some(o => o.id === 'unknown')) setChosen({ ...chosen, [f.id]: 'unknown' })
    else setStage(stage === f.id ? undefined : f.id)
  }
  return (
    <section className="q-screen">
      <h1>{t('check.facts')}</h1><p className="hint">{t('check.factsHint')}</p>
      {ORDER.map(g => {
        const list = FACTS.filter(f => f.group === g && !OWN.includes(f.id) && applies(f, a.age!, sex))
        if (!list.length) return null
        return (
          <div key={g} className="fact-group">
            <h2>{t(`ask.${g}`)}</h2>
            <div className="chips">{list.map(f => <button key={f.id} type="button" className="chip" aria-pressed={!!chosen[f.id]} aria-expanded={f.options.length > 1 && !f.options.some(o => o.id === 'unknown') ? stage === f.id : undefined} onClick={() => tap(f)}>{chosen[f.id] && <Icon name="check" size={16} />}{say(chosen[f.id] && chosen[f.id] !== 'unknown' && f.options.length > 1 ? label(f.id, chosen[f.id]) : label(f.id))}</button>)}</div>
            {stage && list.some(f => f.id === stage) && (
              <div className="stages" role="group" aria-label={t('ask.stage')}>
                <b>{say(label(stage))}<Colon /> {t('ask.stage')}</b>
                {FACT[stage].options.map(o => <button key={o.id} type="button" aria-pressed={chosen[stage] === o.id} onClick={() => { setChosen({ ...chosen, [stage]: o.id }); setStage(undefined) }}>{say(label(stage, o.id))}</button>)}
              </div>
            )}
          </div>
        )
      })}
      <button type="button" className="primary go-on" onClick={() => onDone(chosen)}>{t('start.go')}</button>
    </section>
  )
}

function Result({ a, lan, access, onAgain }: { a: Answers; lan: string[]; access: string; onAgain: () => void }) {
  const { t, say, group, short, lang } = useText(), canvas = useRef<HTMLCanvasElement>(null), [saved, setSaved] = useState(!!loadDiary()?.age)
  const facts = useMemo(() => factsFor(a), [a]), sex = sexOf(a)
  // the doses on this phone go with the code, so that the pharmacy sees them too
  // a photo of a confirmation is not claimed here: this page does not look for it
  const doses = useMemo(() => (loadDiary()?.doses ?? loadDraft()).filter(x => x.date <= TODAY).map(({ proof: _, ...x }) => x), [])
  const r = useMemo(() => analyse(personFor({ age: a.age!, sex, canton: a.canton, facts }, TODAY)), [a, facts, sex])
  const fits = (g: GroupResult) => { const b = bucketOf(g.due, TODAY); return b === 'due' || b === 'later' }
  const rec = r.groups.filter(fits), mine = a.want.length ? rec.filter(g => a.want.includes(g.group)) : rec, more = a.want.length ? rec.filter(g => !a.want.includes(g.group)) : []
  const not = a.want.filter(w => !rec.some(g => g.group === w)).map(w => r.groups.find(g => g.group === w)!)
  useEffect(() => {
    let off = false
    void packIntake({ lang, age: a.age!, sex, canton: a.canton, facts, want: a.want, doses }).then(code => {
      if (!off && canvas.current) void QR.toCanvas(canvas.current, shareLink(`#/c/${code}`, lan, access), { errorCorrectionLevel: 'L', margin: 2, width: 260, color: { dark: '#141414', light: '#ffffff' } })
    })
    return () => { off = true }
  }, [a, facts, sex, lang, lan, access, doses])
  const save = () => {
    if (!confirm(t('diary.saveAsk'))) return
    saveDiary(merge(loadDiary(), { age: a.age, sex, canton: a.canton, facts }, TODAY)); setSaved(true); location.hash = '#/me'
  }
  const row = (g: GroupResult) => {
    const b = bucketOf(g.due, TODAY), v = g.permission.verdict
    return (
      <li key={g.group} className="fit">
        <div className="fit-top"><b>{group(g.group)}</b><Tag d={g.due} visit={TODAY} /></div>
        {g.due.why[0] && <p>{say(g.due.why[0])}</p>}
        <p className="sub"><span className={`here ${v}`}>{t(`here.${v}`)}</span><span>{t(payLabel(g.payment, b === 'later' ? g.due.from! : TODAY))}</span></p>
      </li>
    )
  }
  return (
    <section className="result-screen">
      <div className={rec.length ? 'hero' : 'hero calm'}>
        <h2>{t('check.result')}</h2>
        {rec.length ? <><p className="big"><b className="num">{rec.length}</b><span>{t('check.fit', { n: rec.length })}</span></p><p className="names">{rec.map(g => short(g.group)).join(', ')}</p></>
          : <p className="calm-title">{t('check.none')}</p>}
        <a className="button go" href={`#/map?${rec[0] ? `v=${rec[0].group}&` : ''}c=1`}><Icon name="pin" />{t('hand.map')}</a>
      </div>
      {rec.some(g => g.due.notes.some(n => n.k === 'note.noRecord')) && <p className="intake-note"><Icon name="book" size={20} /><span>{t('check.booklet')}</span></p>}
      {r.stop.map(m => <p key={m.k} className="warn big-warn"><Icon name="alert" /><span>{say(m)} {t('check.stop')}</span></p>)}
      {mine.length > 0 && <section className="card"><ul className="fits">{mine.map(row)}</ul></section>}
      {more.length > 0 && <section className="card"><h2>{t('check.later')}</h2><ul className="fits">{more.map(row)}</ul></section>}
      {not.length > 0 && <section className="card"><ul className="fits">{not.map(g => <li key={g.group} className="fit"><div className="fit-top"><b>{group(g.group)}</b><Tag d={g.due} visit={TODAY} /></div><p>{say(g.due.headline)}</p></li>)}</ul></section>}
      <section className="card qr-card for-pharmacy">
        <canvas ref={canvas} width={260} height={260} />
        <div><h2>{t('check.forPharmacy')}</h2><p>{t('check.forPharmacyHint')}{doses.length > 0 && ` ${t('check.forPharmacyDoses', { n: doses.length })}`}</p></div>
      </section>
      <div className="paper-do">
        {saved ? <a className="button primary" href="#/me">{t('diary.open')}</a> : <button type="button" className="primary" onClick={save}><Icon name="phone" size={18} />{t('check.save')}</button>}
        <button type="button" onClick={onAgain}>{t('check.again')}</button>
      </div>
      <p className="where">{t('check.decides')}</p>
    </section>
  )
}
