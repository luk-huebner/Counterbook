import { useId, useState } from 'react'
import { fmt, type Iso } from '../engine/dates.ts'
import { SECTIONS, type Antigen, type Dose, type ExtraId, type GroupId, type Section } from '../engine/index.ts'
import { CHOICES, NAMES, PRODUCTS, plain } from '../data/products.ts'
import { needsReview, typedDate, type Action, type Row, type State, type View } from './state.ts'
import { Colon, doseDate, useText, type T } from './text.tsx'
import { Crop } from './Photo.tsx'
import { Icon } from './icons.tsx'

/** Where an entry the customer brought comes from: typed in on the phone (with a photo of the confirmation, or put there by a pharmacy's code), or read there from a photo of the booklet. */
const brought = (d: Dose, t: T, short = false) => [d.from !== 'phone' ? t('entry.reported') : d.photo ? t(short ? 'story.phonePhoto' : 'entry.phonePhoto', { n: d.photo })
  : d.proof ? t(short ? 'story.phoneProof' : 'entry.phoneProof') : d.byPharmacy ? t(short ? 'story.phonePharmacy' : 'entry.phonePharmacy') : t('entry.phone'), d.unsure && t('entry.uncertain')].filter(Boolean).join(' · ')
const photoOf = (s: State, r: Row) => (r.entry ? s.photos.find(p => r.id.startsWith(`photo${p.id}t`)) : undefined)
function Evidence({ s, row }: { s: State; row: Row }) {
  const { t } = useText(), photo = photoOf(s, row)
  if (!row.entry) return row.dose.photo !== undefined && row.dose.reported ? <p className="where">{t('entries.phoneEvidence')}</p> : null
  return <>
    {photo && <p className="where">{t('scan.photo', { n: s.photos.indexOf(photo) + 1 })}</p>}
    <Crop photo={photo} box={row.entry.box.row} />
  </>
}
const sectionFor = (a: Antigen[]): Section => (a.some(x => ['D', 'T', 'P', 'IPV'].includes(x)) ? 'dtp' : a.some(x => ['M', 'Mu', 'R'].includes(x)) ? 'mmr' : a.includes('TBE') ? 'tbe' : a.some(x => ['FLU', 'FLUhd', 'COV'].includes(x)) ? 'flu' : 'other')

// ---- entries the result depends on ---------------------------------------------------------------------
export function Look({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t, say, short, pair } = useText(), r = v.result
  const doubts = new Map<string, { group: GroupId | ExtraId; lines: string[] }[]>()
  for (const g of [...(r?.groups ?? []), ...(r?.extras ?? [])]) for (const d of g.doubts) doubts.set(d.doseId, [...(doubts.get(d.doseId) ?? []), { group: g.group, lines: d.branches.map(b => pair(say(b.label), say(b.headline))) }])
  const rows = v.rows.filter(row => needsReview(row) || doubts.has(row.id))
  if (!rows.length) return null
  return (
    <section className="card look">
      <header><h2><Icon name="alert" />{t(rows.every(row => doubts.has(row.id)) ? 'entries.look' : 'entries.review')}</h2></header>
      {rows.map(row => {
        const hits = doubts.get(row.id) ?? []
        return (
          <div key={row.id} className="doubt">
            <Quick row={row} s={s} v={v} dispatch={dispatch} />
            {hits.length > 0 && <ul className="branches">{hits.map(h => <li key={h.group}><b>{short(h.group)}</b>{h.lines.map((l, i) => <span key={i}>{l}</span>)}</li>)}</ul>}
          </div>
        )
      })}
    </section>
  )
}

/** The photo of one line with every plausible reading as a button. */
function Quick({ row, s, v, dispatch }: { row: Row; s: State; v: View; dispatch: (a: Action) => void }) {
  const { t } = useText(), [more, setMore] = useState(false)
  const d = row.dose, edit = (value: State['edits'][string]) => dispatch({ do: 'edit', id: row.id, value })
  const datesOpen = (d.precision === 'day' && d.dates.length > 1) || (row.entry?.dateLevel === 'check' && !s.edits[row.id]?.dates), namesOpen = !!d.others?.length
  const dayChoices = d.precision === 'day' ? d.dates : (row.entry?.dateOptions ?? []).filter(o => o.precision === 'day').map(o => o.iso).slice(0, 3)
  return <>
    <Evidence s={s} row={row} />
    <p className="read"><b>{d.label}</b>, <span className="num">{doseDate(d, t)}</span>{d.reported ? <em>{brought(d, t)}</em> : needsReview(row) && <em>{t('entry.uncertain')}</em>}</p>
    {!more && <>
      {datesOpen && dayChoices.length > 0 && <div className="chips"><span>{t('entry.date')}<Colon /></span>{dayChoices.map(x => <button key={x} type="button" className="chip num" onClick={() => edit({ dates: [x], precision: 'day' })}>{fmt(x)}</button>)}</div>}
      {namesOpen && <div className="chips"><span>{t('entry.vaccine')}<Colon /></span>{[...(d.antigens.length ? [{ label: d.label, antigens: d.antigens }] : []), ...d.others!].map(x => <button key={x.label} type="button" className="chip" onClick={() => edit({ label: x.label, antigens: x.antigens })}>{x.label}</button>)}</div>}
      <div className="chips">
        <button type="button" className="chip" onClick={() => setMore(true)}>{t('entry.correct')}</button>
        {d.reported && !d.unsure && (d.photo === undefined || (d.dates.length === 1 && d.antigens.length > 0)) && <button type="button" className="chip" onClick={() => edit({ reported: false, ...(d.photo !== undefined ? { confirmed: true } : {}) })}>{t('entry.counts')}</button>}
        <button type="button" className="chip" onClick={() => edit({ excluded: true })}>{t('entry.exclude')}</button>
      </div>
    </>}
    {more && <Editor row={row} s={s} v={v} dispatch={dispatch} onDone={() => setMore(false)} />}
  </>
}

// ---- the whole list --------------------------------------------------------------------------------------
export function Entries({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t } = useText(), [open, setOpen] = useState<string>(), [adding, setAdding] = useState(false)
  const booklet = s.photos.length > 0, [all, setAll] = useState(false), show = all || !booklet
  const ignored = new Set(v.result?.ignored ?? [])
  const bySection = SECTIONS.map(sec => ({ sec, rows: v.rows.filter(r => (r.entry?.section ?? sectionFor(r.dose.antigens)) === sec) })).filter(x => x.rows.length)
  return (
    <section className="card entries">
      <header><h2>{t(booklet ? 'entries.title' : 'entries.titleManual')}</h2>{v.rows.length > 0 && <span className="count num">{v.rows.length}</span>}</header>
      {!v.rows.length && !booklet && <p className="where">{t('entries.none')}</p>}
      {show && bySection.map(({ sec, rows }) => (
        <div key={sec} className="sec">
          <h3>{t(`section.${sec}`)}</h3>
          <ul>{rows.map(r => {
            const d = r.dose, on = open === r.id, mark = d.excluded || ignored.has(r.id) ? 'excluded' : needsReview(r) ? 'unsure' : r.state === 'confirmed' ? 'ok' : ''
            return (
              <li key={r.id} className={mark}>
                <button type="button" className="entry" aria-expanded={on} onClick={() => setOpen(on ? undefined : r.id)}>
                  {d.precision === 'range' || !d.dates.length
                    ? <span className="num date none">{t('entry.unreadable')}<Icon name="pencil" size={14} /></span>
                    : <span className="num date">{doseDate(d, t)}</span>}
                  <span className="vac">{d.label}</span>
                  <span className="mark">{d.excluded ? t('entry.excluded') : ignored.has(r.id) ? t('entry.ignored') : d.reported ? brought(d, t, true) : mark === 'unsure' ? t('entry.uncertain') : mark === 'ok' ? t('entry.confirmed') : r.state === 'added' ? t('entry.added') : r.entry?.copied ? t('entry.copied') : ''}</span>
                </button>
                {on && <div className="edit-box"><Evidence s={s} row={r} /><Editor row={r} s={s} v={v} dispatch={dispatch} onDone={() => setOpen(undefined)} /></div>}
              </li>
            )
          })}</ul>
        </div>
      ))}
      <div className="foot">
        {booklet && v.rows.length > 0 && <button type="button" className={all ? 'link' : 'all'} aria-expanded={all} onClick={() => setAll(!all)}>{all ? t('entries.hide') : <>{t('entries.all', { n: v.rows.length })}<Icon name="down" size={18} /></>}</button>}
        {!adding && <button type="button" className="add-entry" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{t('entries.add')}</button>}
      </div>
      {adding && <Add s={s} v={v} onAdd={dose => dispatch({ do: 'add', dose })} onClose={() => setAdding(false)} />}
    </section>
  )
}

const KNOWN = [...new Map([...CHOICES, ...PRODUCTS.map(p => ({ label: p.name, antigens: p.antigens }))].map(x => [x.label, x])).values()]
export function vaccineFromText(text: string): { label: string; antigens: Antigen[] } | undefined {
  const k = plain(text)
  if (!k) return
  return KNOWN.find(x => plain(x.label) === k) ?? NAMES.filter(n => n.key === k).map(n => ({ label: n.label, antigens: n.antigens }))[0]
}
export function VaccineInput({ value, onChange, bad, id }: { value: string; onChange: (s: string) => void; bad?: boolean; id?: string }) {
  const { t } = useText(), list = useId()
  return <><input id={id} list={list} value={value} placeholder={t('entry.pick')} autoComplete="off" aria-invalid={bad || undefined} onChange={e => onChange(e.target.value)} /><datalist id={list}>{KNOWN.map(x => <option key={x.label} value={x.label} />)}</datalist></>
}

function Editor({ row, s, v, dispatch, onDone }: { row: Row; s: State; v: View; dispatch: (a: Action) => void; onDone: () => void }) {
  const { t } = useText(), id = useId(), d = row.dose, e = row.entry
  const previous = s.edits[row.id]
  const ambiguousDate = d.unsure || (d.precision === 'day' && d.dates.length > 1) || (e && e.dateLevel !== 'sure' && !previous?.dates)
  const ambiguousName = d.unsure || !!d.others?.length || (e && e.nameLevel !== 'sure' && !previous?.antigens)
  const start = !ambiguousDate && d.dates.length && d.precision !== 'range' ? doseDate(d, t) : ''
  const [date, setDate] = useState(start), [vac, setVac] = useState(!ambiguousName && d.antigens.length ? d.label : ''), [bad, setBad] = useState('')
  const edit = (value: State['edits'][string] | null) => dispatch({ do: 'edit', id: row.id, value })
  const save = () => {
    const change: NonNullable<State['edits'][string]> = { confirmed: true }
    if (date !== start || !start) {
      const x = typedDate(date, v.birth ?? '1900-01-01', s.visit)
      if (!x) return setBad('date')
      change.dates = x.dates
      change.precision = x.precision
    }
    if (ambiguousName || vac !== d.label || !d.antigens.length) {
      const x = vaccineFromText(vac)
      if (!x) return setBad('vac')
      change.label = x.label
      change.antigens = x.antigens
    }
    edit(change)
    onDone()
  }
  const days: Iso[] = [...new Set((e?.dateOptions ?? []).filter(o => o.precision === 'day').map(o => o.iso))]
  return (
    <form className="editor" onSubmit={ev => { ev.preventDefault(); save() }}>
      <label htmlFor={`${id}d`}>{t('entry.date')}</label>
      <input id={`${id}d`} className="num" value={date} placeholder={t('entry.dateHint')} autoFocus={!start} autoComplete="off" aria-invalid={bad === 'date' || undefined} onChange={ev => { setDate(ev.target.value); setBad('') }} />
      {ambiguousDate && days.length > 0 && <div className="chips">{days.map(x => <button key={x} type="button" className="chip num" aria-pressed={date === fmt(x)} onClick={() => setDate(fmt(x))}>{fmt(x)}</button>)}</div>}
      {bad === 'date' && <p className="bad">{t('entry.badDate')}</p>}
      <label htmlFor={`${id}v`}>{t('entry.vaccine')}</label>
      <VaccineInput id={`${id}v`} value={vac} bad={bad === 'vac'} onChange={x => { setVac(x); setBad('') }} />
      {e && e.nameLevel !== 'sure' && e.nameOptions.length > 0 && <div className="chips">{e.nameOptions.map(x => <button key={x.label} type="button" className="chip" aria-pressed={vac === x.label} onClick={() => setVac(x.label)}>{x.label}</button>)}</div>}
      {e && <label className="tick"><input type="checkbox" checked={!!d.reported} onChange={ev => edit({ reported: ev.target.checked })} />{t('entry.reportedLong')}</label>}
      {e?.lot && <p className="where">{t('entry.lot', { x: e.lot })}</p>}
      <div className="buttons">
        <button type="submit" className="primary">{date === start && vac === d.label && e ? t('entry.ok') : t('save')}</button>
        {(e || d.photo !== undefined) && <button type="button" onClick={() => { edit({ excluded: !d.excluded }); onDone() }}>{t(d.excluded ? 'entry.include' : 'entry.exclude')}</button>}{!e && <button type="button" onClick={() => { dispatch({ do: 'removeAdded', id: row.id }); onDone() }}><Icon name="trash" size={16} />{t('entry.delete')}</button>}
        {s.edits[row.id] && <button type="button" className="link" onClick={() => { edit(null); onDone() }}>{t('entry.reset')}</button>}
      </div>
    </form>
  )
}

/** "Add a vaccination" right where the photos were read: an entry the photos missed, typed in at the counter. */
export function AddHere({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t } = useText(), [adding, setAdding] = useState(false)
  // what was typed in here shows here too (the full list further down stays folded after a scan)
  const typed = v.rows.filter(r => r.state === 'added' && r.dose.from !== 'phone')
  return <>
    {typed.length > 0 && <ul className="added-here">{typed.map(r => <li key={r.id}><b>{r.dose.label}</b>, <span className="num">{doseDate(r.dose, t)}</span> · {t('entry.added')}</li>)}</ul>}
    {adding ? <Add s={s} v={v} onAdd={dose => dispatch({ do: 'add', dose })} onClose={() => setAdding(false)} />
      : <button type="button" className="add-entry" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{t('entries.add')}</button>}
  </>
}

let added = 0
function Add({ s, v, onAdd, onClose }: { s: State; v: View; onAdd: (d: Dose) => void; onClose: () => void }) {
  const { t } = useText(), id = useId(), [date, setDate] = useState(''), [vac, setVac] = useState(''), [memory, setMemory] = useState(false), [bad, setBad] = useState('')
  return (
    <form className="editor add" onSubmit={e => {
      e.preventDefault()
      const x = typedDate(date, v.birth ?? '1900-01-01', s.visit), y = vaccineFromText(vac)
      if (!x) return setBad('date')
      if (!y) return setBad('vac')
      onAdd({ id: `added${++added}`, dates: x.dates, precision: x.precision, antigens: y.antigens, label: y.label, ...(memory ? { reported: true } : {}) })
      setDate(''); setVac(''); setBad('')
      ;(document.getElementById(`${id}d`) as HTMLInputElement | null)?.focus()
    }}>
      <label htmlFor={`${id}d`}>{t('entry.date')}</label>
      <input id={`${id}d`} className="num" value={date} placeholder={t('entry.dateHint')} autoFocus autoComplete="off" aria-invalid={bad === 'date' || undefined} onChange={e => { setDate(e.target.value); setBad('') }} />
      {bad === 'date' && <p className="bad">{t('entry.badDate')}</p>}
      <label htmlFor={`${id}v`}>{t('entry.vaccine')}</label>
      <VaccineInput id={`${id}v`} value={vac} bad={bad === 'vac'} onChange={x => { setVac(x); setBad('') }} />
      {bad === 'vac' && <p className="bad">{t('entry.badVaccine')}</p>}
      <label className="tick"><input type="checkbox" checked={memory} onChange={e => setMemory(e.target.checked)} />{t('entry.reportedLong')}</label>
      <div className="buttons"><button type="submit" className="primary">{t('entries.add')}</button><button type="button" onClick={onClose}>{t('close')}</button></div>
    </form>
  )
}

