import { useEffect, useMemo, useRef, useState } from 'react'
import QR from 'qrcode'
import { fmt } from '../engine/dates.ts'
import { applies, FACT, FACTS, type Canton, type Facts } from '../engine/index.ts'
import type { Fact } from '../engine/facts.ts'
import type { MsgKey } from '../i18n/engine.ts'
import { OWN, TODAY, type Photo } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { CantonSelect } from './Person.tsx'
import { Sources } from './Source.tsx'
import { bookDose, bookLanes, cleanName, deleteDiary, keepDraftDiary, loadDiary, loadDraftDiary, phoneDose, saveDiary, span, type Diary, type DiaryDose } from './diary.ts'
import { Big, PickPhotos } from './Photo.tsx'
import { prepare } from './photo.ts'
import { Booklet } from './Booklet.tsx'
import { MyTrip } from './Travel.tsx'
import { dropPages, forgetPhotos, heldPhoto, hold, keepHeld, letGo, loadHeld } from './shelf.ts'
import { ics } from './hand.ts'
import { board, pastLanes, shareOf } from './board.ts'
import { Got } from './Got.tsx'
import { History } from './Charts.tsx'
import { packIntake } from './intake.ts'
import { shareLink } from './net.ts'

/**
 * The customer's own profile: age, canton, health and the vaccinations given, brought to the pharmacy as a code.
 * The phone works out nothing about what is due: that is checked at the counter, with the pharmacist.
 */
const ORDER = ['immune', 'heart', 'lung', 'organs', 'life'] as const
/** Pharmacies vaccinate from 16: the cantons' table and, for the insurance, the KLV. */
const MIN_AGE = 16
const label = (id: string, option?: string) => ({ k: (option ? `fact.${id}.${option}` : `fact.${id}`) as MsgKey })
/** What the person said applies. A "no" from an older page counts as not said: the pharmacy asks. */
const named = (f?: Facts): [string, string][] => Object.entries(f ?? {}).filter((x): x is [string, string] => { const [id, v] = x; return !!v && v !== 'no' && !!FACT[id] && FACT[id].group !== 'safety' && !OWN.includes(id) })
const empty = (): Diary => ({ v: 1, doses: [], visits: [], since: TODAY })

export function DiaryPage({ lan, access, reader }: { lan: string[]; access: string; reader: boolean }) {
  const { t, say, group, canton } = useText()
  const [saved, setSaved] = useState(loadDiary), [draft, setDraft] = useState(() => (loadDiary() ? undefined : loadDraftDiary(TODAY)))
  const [got, setGot] = useState(false), [code, setCode] = useState(false), [edit, setEdit] = useState<'person' | 'health'>(), [round, setRound] = useState(0)
  const [big, setBig] = useState<Photo>(), [, setShelf] = useState(0)
  const d = saved ?? draft ?? empty(), latest = useRef(d)
  latest.current = d
  useEffect(() => { if (!saved) keepDraftDiary(draft) }, [saved, draft])
  // nothing is written to the phone before the person agrees
  const put = (x: Diary) => { if (!confirm(t('diary.saveAsk'))) return; saveDiary(x); keepHeld(); keepDraftDiary(); setSaved(x); setDraft(undefined) }
  // the confirmation photos this phone kept
  useEffect(() => {
    if (!saved) return
    let off = false
    void loadHeld(saved.doses.flatMap(x => (x.proof !== undefined ? [x.proof] : []))).then(found => { if (!off && found.length) setShelf(n => n + 1) })
    return () => { off = true }
  }, [!!saved])
  // a change is kept where the page already is: on the phone once saved, otherwise in this tab
  const commit = (x: Diary) => { latest.current = x; if (saved) { saveDiary(x); setSaved(x) } else { keepDraftDiary(x); setDraft(x) } }
  // for what arrives later, such as a booklet photo that was being read: applied to the page as it is by then
  const change = (f: (x: Diary) => Diary) => commit(f(latest.current))
  const full = [d.firstName, d.name].filter(Boolean).join(' ')
  // what the person's page already shows, for the travel vaccinations the destination lists
  const had = useMemo(() => [...d.doses.map(phoneDose), ...(d.book ?? []).map(bookDose)].map(x => ({ label: x.label, antigens: x.antigens, date: x.dates[0] })), [d.doses, d.book])
  // a photo of the confirmation, if this tab or this phone has it
  const proofOf = (x: DiaryDose) => (x.proof !== undefined ? heldPhoto(x.proof)?.url : undefined)
  const addProof = async (x: DiaryDose, files: File[]) => {
    if (!files[0]) return
    const id = -Date.now()
    hold(id, await prepare(files[0]))
    if (saved) keepHeld()
    change(y => ({ ...y, doses: y.doses.map(z => (z.group === x.group && z.date === x.date ? { ...z, proof: id } : z)) }))
  }
  const dropDose = (i: number) => { const x = d.doses[i]; if (x?.proof !== undefined) letGo(x.proof); commit({ ...d, doses: d.doses.filter((_, j) => j !== i) }) }
  const known = d.age !== undefined && !!d.canton, said = named(d.facts), lanes = pastLanes([...d.doses, ...bookLanes(d.book)], TODAY)
  // only a date the pharmacy planned: the rules are not run on this phone
  const next = board(d, undefined, TODAY).next, left = next && span(TODAY, next.date)
  const remind = () => {
    const list = d.visits.filter(v => v.date > TODAY).map(v => ({ date: v.date, title: `${t('col.vaccine')}: ${[...new Set(v.groups)].map(group).join(', ')}`, note: t('hand.bring') }))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([ics(list, TODAY)], { type: 'text/calendar' })); a.download = 'impfungen.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  // down to the booklet card, its camera button ready (no #anchor: the hash is the page)
  const toBook = () => {
    const card = document.getElementById('book')
    card?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    card?.querySelector<HTMLElement>('.add-pages input')?.focus({ preventScroll: true })
  }
  const codeButton = <button type="button" className="go" onClick={() => setCode(true)}><Icon name="qr" />{t('diary.codeShow')}</button>
  return (
    <main className="paper diary">
      {next ? (
        <section className="hero glow">
          <div className="hero-top">
            <div>
              <h2>{t('diary.next')}</h2>
              <p className="names">{next.groups.map(g => group(g)).join(', ')}</p>
              <p className="from num">{fmt(next.date)}</p>
            </div>
            <Orbit share={shareOf(next, TODAY)} big={left!.n > 0 ? String(left!.n) : t('plan.today')} small={left!.n > 0 ? t(left!.key, { n: left!.n }) : ''} />
          </div>
          <button type="button" className="go" onClick={remind}><Icon name="calendar" />{t('diary.remind')}</button>
          <p className="from">{t('me.planned')}</p>
        </section>
      ) : known ? (
        <section className="hero calm me-hero">
          <h2>{t('diary.code')}</h2>
          <p className="names">{t('me.codeHint')}</p>
          {codeButton}
        </section>
      ) : (
        <section className="hero calm me-hero">
          <h2>{t('me.title')}</h2>
          <p className="names">{t('me.intro')}</p>
          {/* the booklet needs no age or canton: a new profile can start with it */}
          {reader && <button type="button" className="go" onClick={toBook}><Icon name="camera" />{t('me.book')}</button>}
        </section>
      )}

      <section className="card me-card">
        <header><h2>{t('diary.health')}</h2>{known && !edit && <button type="button" className="link" onClick={() => setEdit('person')}>{t('me.edit')}</button>}</header>
        {!known || edit === 'person'
          ? <PersonForm d={d} onDone={x => { commit({ ...d, ...x }); setEdit(undefined) }} onCancel={known ? () => setEdit(undefined) : undefined} />
          : <p>{full && <><b>{full}</b>{' · '}</>}{[t('person.years', { n: d.age! }), d.sex && t(`person.${d.sex}`), `${t('person.home')} ${canton(d.canton!)}`].filter(Boolean).join(' · ')}</p>}
        {known && edit !== 'person' && <>
          <h3>{t('me.health')}</h3>
          {edit === 'health'
            ? <Health d={d} onDone={facts => { commit({ ...d, facts }); setEdit(undefined) }} />
            : <>
              <p className={said.length ? undefined : 'where'}>{said.length ? said.map(([id, v]) => say(label(id, v === 'unknown' || v === 'yes' ? undefined : v))).join(' · ') : t('me.healthNone')}</p>
              {!edit && <button type="button" className="link" onClick={() => setEdit('health')}>{t(said.length ? 'me.edit' : 'me.healthAdd')}</button>}
            </>}
          <p className="where">{t('me.healthHint')}</p>
        </>}
      </section>

      {/* the booklet and the trip need no age or canton: anyone can start with them */}
      <Booklet key={round} d={d} change={change} kept={!!saved} reader={reader} />
      <MyTrip trip={d.trip} onChange={trip => change(x => ({ ...x, trip }))} list={had} />

      <section className="card me-card">
        <header><h2>{t('chart.done')}</h2></header>
        {lanes.length ? <History lanes={lanes} today={TODAY} /> : <p className="where">{t('me.noDoses')}</p>}
        {d.doses.length > 0 && (
          <ul className="mine">{d.doses.map((x, i) => ({ x, i, url: proofOf(x) })).reverse().map(({ x, i, url }) => (
            <li key={i}>
              {url && <button type="button" className="proof" onClick={() => setBig({ id: x.proof!, status: 'done', view: url })} aria-label={`${t('diary.proof')}: ${group(x.group)}`}><img src={url} alt="" /></button>}
              <span>{group(x.group)}, <span className="num">{fmt(x.date)}</span>{x.booster && ` · ${t('diary.gotBooster')}`}<small>{t(x.by === 'pharmacy' ? 'diary.fromPharmacy' : 'diary.mine')}{url && ` · ${t('diary.proof')}`}</small>
                {x.by === 'me' && !url && <PickPhotos onFiles={files => void addProof(x, files)} className="link proof-add"><Icon name="camera" size={16} />{t('diary.proofAdd')}</PickPhotos>}</span>
              {x.by === 'me' && <button type="button" className="link" onClick={() => dropDose(i)}>{t('diary.remove')}</button>}
            </li>
          ))}</ul>
        )}
        <button type="button" className="primary got-button" onClick={() => setGot(true)}><Icon name="plus" size={22} />{t('diary.got')}</button>
      </section>

      {next && known && (
        <section className="card qr-card">
          <Icon name="qr" size={40} />
          <div><h2>{t('diary.code')}</h2><p>{t('me.codeHint')}</p></div>
          <button type="button" className="primary" onClick={() => setCode(true)}>{t('diary.codeShow')}</button>
        </section>
      )}

      {!saved && draft && (
        <section className="draft">
          <p><Icon name="alert" size={18} /><span>{t('diary.draft')}</span></p>
          <button type="button" className="primary" onClick={() => put(d)}><Icon name="phone" size={18} />{t('check.save')}</button>
        </section>
      )}
      <p className="where">{t(saved ? 'diary.where' : 'me.where')}</p>
      {(saved || draft) && <button type="button" className="delete" onClick={() => { if (confirm(t('diary.deleteAsk'))) { deleteDiary(); keepDraftDiary(); void dropPages(); forgetPhotos(); setSaved(undefined); setDraft(undefined); setEdit(undefined); setRound(round + 1) } }}><Icon name="trash" size={18} />{t('diary.delete')}</button>}
      {got && <Got d={d} commit={commit} kept={!!saved} onClose={() => setGot(false)} />}
      {big && <Big photo={big} onClose={() => setBig(undefined)} />}
      {code && <CodeDialog d={d} lan={lan} access={access} onClose={() => setCode(false)} />}
    </main>
  )
}

/** Age, sex and canton: what the code needs. A single digit may still become "18", so a young age is only refused at "done". */
function PersonForm({ d, onDone, onCancel }: { d: Diary; onDone: (x: Pick<Diary, 'firstName' | 'name' | 'age' | 'sex' | 'canton'>) => void; onCancel?: () => void }) {
  const { t } = useText()
  const [first, setFirst] = useState(d.firstName ?? ''), [last, setLast] = useState(d.name ?? '')
  const [age, setAge] = useState(d.age === undefined ? '' : String(d.age)), [sex, setSex] = useState<'f' | 'm' | 'none' | undefined>(d.sex ?? (d.age !== undefined ? 'none' : undefined))
  const [place, setPlace] = useState<Canton | undefined>(d.canton), [tried, setTried] = useState(false)
  const n = Number(age), number = /^\d{1,3}$/.test(age) && n >= 1 && n <= 110, young = number && n < MIN_AGE && (tried || age.length > 1)
  return (
    <form className="me-form" onSubmit={e => { e.preventDefault(); setTried(true); if (number && n >= MIN_AGE && place) onDone({ firstName: cleanName(first), name: cleanName(last), age: n, sex: sex === 'f' || sex === 'm' ? sex : undefined, canton: place }) }}>
      {/* optional: the pharmacy sees it with the code, so the person need not spell it at the counter */}
      <div className="me-names">
        <div className="me-field"><label htmlFor="me-first">{t('person.first')}</label><input id="me-first" value={first} maxLength={60} autoComplete="off" onChange={e => setFirst(e.target.value)} /></div>
        <div className="me-field"><label htmlFor="me-last">{t('me.last')}</label><input id="me-last" value={last} maxLength={60} autoComplete="off" onChange={e => setLast(e.target.value)} /></div>
        <small className="where">{t('me.nameHint')}</small>
      </div>
      <div className="me-field">
        <label htmlFor="me-age">{t('check.age')}</label>
        <div className="age-in"><input id="me-age" className="num" inputMode="numeric" autoComplete="off" maxLength={3} value={age} aria-invalid={young || undefined} onChange={e => { setAge(e.target.value.replace(/\D/g, '')); setTried(false) }} /><span>{t('check.years')}</span></div>
      </div>
      {young && <div className="warn young" role="alert"><Icon name="alert" size={18} /><div><p>{t('check.under16')}</p><Sources inline list={[{ id: 'under16' }]} /></div></div>}
      <div className="me-field">
        <span id="me-sex">{t('check.sex')}</span>
        <div className="seg" role="group" aria-labelledby="me-sex">{([['f', t('check.f')], ['m', t('check.m')], ['none', t('check.sexNone')]] as const).map(([v, text]) => <button key={v} type="button" aria-pressed={sex === v} onClick={() => setSex(v)}>{text}</button>)}</div>
        <small className="where">{t('check.sexHint')}</small>
      </div>
      <div className="me-field">
        <label htmlFor="me-canton">{t('check.canton')}</label>
        <CantonSelect id="me-canton" value={place} empty="–" onChange={setPlace} />
      </div>
      <div className="me-do">
        {onCancel && <button type="button" onClick={onCancel}>{t('close')}</button>}
        <button type="submit" className="primary" disabled={!number || young || !place}>{t('diary.finish')}</button>
      </div>
    </form>
  )
}

/** Illnesses and situations as buttons, grouped as at the counter. What is not picked stays open: the pharmacist asks. */
function Health({ d, onDone }: { d: Diary; onDone: (f: Facts) => void }) {
  const { t, say } = useText(), [chosen, setChosen] = useState<Facts>(() => Object.fromEntries(named(d.facts))), [stage, setStage] = useState<string>()
  const tap = (f: Fact) => {
    if (chosen[f.id]) { const { [f.id]: _, ...rest } = chosen; setChosen(rest); if (stage === f.id) setStage(undefined); return }
    if (f.options.length === 1) setChosen({ ...chosen, [f.id]: f.options[0].id })
    else setStage(stage === f.id ? undefined : f.id)
  }
  const pick = (id: string, v: string) => { setChosen({ ...chosen, [id]: v }); setStage(undefined) }
  return (
    <div className="me-health">
      {ORDER.map(g => {
        const list = FACTS.filter(f => f.group === g && !OWN.includes(f.id) && applies(f, d.age!, d.sex))
        if (!list.length) return null
        return (
          <div key={g} className="fact-group">
            <h4>{t(`ask.${g}`)}</h4>
            <div className="chips">{list.map(f => {
              const v = chosen[f.id], staged = !!v && v !== 'unknown' && f.options.length > 1
              return <button key={f.id} type="button" className="chip" aria-pressed={!!v} aria-expanded={f.options.length > 1 ? stage === f.id : undefined} onClick={() => tap(f)}>{v && <Icon name="check" size={16} />}{say(staged ? label(f.id, v) : label(f.id))}</button>
            })}</div>
            {stage && list.some(f => f.id === stage) && (
              <div className="stages" role="group" aria-label={t('ask.stage')}>
                <b>{say(label(stage))}<Colon /> {t('ask.stage')}</b>
                {FACT[stage].options.filter(o => o.id !== 'unknown').map(o => <button key={o.id} type="button" aria-pressed={chosen[stage] === o.id} onClick={() => pick(stage, o.id)}>{say(label(stage, o.id))}</button>)}
                <button type="button" aria-pressed={chosen[stage] === 'unknown'} onClick={() => pick(stage, 'unknown')}>{t('check.unsure')}</button>
              </div>
            )}
          </div>
        )
      })}
      <button type="button" className="primary" onClick={() => onDone(chosen)}>{t('diary.finish')}</button>
    </div>
  )
}

/** The time to the next date as a ring that fills while it comes closer. */
function Orbit({ share, big, small }: { share: number; big: string; small: string }) {
  const R = 54, C = 2 * Math.PI * R, a = share * 2 * Math.PI - Math.PI / 2
  return (
    <div className="orbit" role="img" aria-label={`${big} ${small}`}>
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <defs><linearGradient id="orbit-fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffb3b5" /><stop offset="1" stopColor="#ff0004" /></linearGradient></defs>
        <circle cx="64" cy="64" r={R} className="orbit-track" />
        {share > 0 && <circle cx="64" cy="64" r={R} className="orbit-fill" strokeDasharray={`${share * C} ${C}`} transform="rotate(-90 64 64)" />}
        <circle cx={64 + R * Math.cos(a)} cy={64 + R * Math.sin(a)} r="5" className="orbit-dot" />
      </svg>
      <b className="num">{big}</b>{small && <span>{small}</span>}
    </div>
  )
}

/** The customer's code for the pharmacy: age, canton, what the person said applies and the doses on this phone. Made on the phone, nothing is sent. */
function CodeDialog({ d, lan, access, onClose }: { d: Diary; lan: string[]; access: string; onClose: () => void }) {
  const { t, lang } = useText(), ref = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  useEffect(() => {
    let off = false
    // the booklet entries go with their photo's number, as the person will show it
    const book = (d.book ?? []).map(x => ({ ...x, photo: (d.pages ?? []).indexOf(x.photo) + 1 }))
    // a trip goes along once it says where to, unless it is over
    const trip = d.trip && (d.trip.country || d.trip.where?.trim()) && !(d.trip.leave && d.trip.leave < TODAY) ? d.trip : undefined
    void packIntake({ firstName: d.firstName, name: d.name, lang, age: d.age!, sex: d.sex, canton: d.canton!, facts: Object.fromEntries(named(d.facts)), want: [], doses: d.doses.filter(x => x.date <= TODAY).map(x => ({ ...x, proof: x.proof !== undefined && !!heldPhoto(x.proof) })), book, trip }).then(code => {
      if (!off && canvas.current) void QR.toCanvas(canvas.current, shareLink(`#/c/${code}`, lan, access), { errorCorrectionLevel: 'L', margin: 2, width: 300, color: { dark: '#141414', light: '#ffffff' } })
    })
    return () => { off = true }
  }, [d, lang, lan, access])
  return (
    <dialog ref={ref} className="code-dialog" onClose={onClose} onClick={e => e.target === ref.current && ref.current?.close()} aria-label={t('diary.code')}>
      <h2>{t('diary.code')}</h2>
      <canvas ref={canvas} width={300} height={300} />
      <p className="where">{t('diary.codeHint')}</p>
      <button type="button" className="primary" onClick={() => ref.current?.close()}>{t('close')}</button>
    </dialog>
  )
}
