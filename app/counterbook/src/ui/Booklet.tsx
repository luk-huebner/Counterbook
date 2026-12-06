import { useEffect, useId, useRef, useState } from 'react'
import { TODAY, typedDate, type Photo } from './state.ts'
import { VaccineInput, vaccineFromText } from './Entries.tsx'
import { fmt } from '../engine/dates.ts'
import { Colon, doseDate, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { Big, PickPhotos } from './Photo.tsx'
import { matching, prepare } from './photo.ts'
import { readPhoto } from './net.ts'
import { diseasesOf } from './history.ts'
import { heldIds, heldPhoto, hold, keepHeld, letGo, loadHeld } from './shelf.ts'
import type { BookEntry, Diary } from './diary.ts'
import { byDate, entriesFrom } from './book.ts'

interface Page { id: number; status: Photo['status']; url?: string; file?: Blob }

/**
 * Photos of the person's own booklet in the profile: read on the spot, looked over by the person, carried to the
 * pharmacy in the code. The photos stay on the phone, to be shown at the counter.
 */
export function Booklet({ d, change, kept, reader }: { d: Diary; change: (f: (x: Diary) => Diary) => void; kept: boolean; reader: boolean }) {
  const { t } = useText()
  const [pages, setPages] = useState<Page[]>(() => (d.pages ?? []).flatMap(id => { const x = heldPhoto(id); return x ? [{ id, status: 'done' as const, url: x.url }] : [] }))
  const [big, setBig] = useState<Photo>(), keep = useRef(kept), [adding, setAdding] = useState(false), [editing, setEditing] = useState<number>()
  const set = (id: number, x: Partial<Page>) => setPages(old => old.map(p => (p.id === id ? { ...p, ...x } : p)))

  // the photos this phone kept; once the person keeps the profile, the ones taken before are kept too
  useEffect(() => {
    keep.current = kept
    if (!kept) return
    keepHeld()
    let off = false
    void loadHeld(d.pages ?? []).then(found => {
      if (!off && found.length) setPages(old => [...old, ...found.filter(id => !old.some(p => p.id === id)).map(id => ({ id, status: 'done' as const, url: heldPhoto(id)!.url }))])
    })
    return () => { off = true }
  }, [kept])

  const read = async (id: number, file: Blob) => {
    set(id, { status: 'reading' })
    try {
      const upright = await prepare(file), raw = await readPhoto(upright)
      const url = await matching(upright, raw.angle, raw.width, raw.height) ?? URL.createObjectURL(upright)
      hold(id, await (await fetch(url)).blob(), url)
      if (keep.current) keepHeld()
      set(id, { status: 'done', url, file: undefined })
      const found = entriesFrom(raw, id)
      change(x => ({ ...x, pages: [...(x.pages ?? []).filter(p => p !== id), id], book: [...(x.book ?? []).filter(e => e.photo !== id), ...found] }))
    } catch (e) {
      console.warn('booklet photo not read', e)
      set(id, { status: 'failed' })
    }
  }
  const add = async (files: File[]) => {
    let next = Math.max(0, ...(d.pages ?? []), ...heldIds(), ...pages.map(p => p.id)) + 1
    const fresh = files.map(file => ({ id: next++, status: 'reading' as const, file }))
    setPages(old => [...old, ...fresh])
    for (const p of fresh) await read(p.id, p.file) // one after the other, as the reader works
  }
  const drop = (p: Page, n: number) => {
    const lose = (d.book ?? []).filter(e => e.photo === p.id).length
    if (lose && !confirm(t('book.dropAsk', { n, k: lose }))) return
    letGo(p.id)
    setPages(old => old.filter(y => y.id !== p.id))
    change(y => ({ ...y, pages: (y.pages ?? []).filter(id => id !== p.id), book: (y.book ?? []).filter(e => e.photo !== p.id) }))
  }

  // in the order taken; numbered as the pharmacy will see them
  const order = [...(d.pages ?? []), ...pages.filter(p => !d.pages?.includes(p.id)).map(p => p.id)]
  const shown = order.map(id => pages.find(p => p.id === id) ?? { id, status: 'done' as const })
  const number = (id: number) => order.indexOf(id) + 1
  const book = (d.book ?? []).map((e, i) => ({ e, i })).sort((a, b) => byDate(a.e, b.e))
  const busy = shown.filter(p => p.status === 'reading').length, unsure = book.filter(x => x.e.unsure).length
  const names = (e: BookEntry) => diseasesOf(e.antigens).filter(x => x !== 'other').map(x => t(`dis.${x}`)).join(', ')
  return (
    <section className="card me-card book" id="book">
      <header><h2>{t('book.title')}</h2>{book.length > 0 && <span className="count num">{book.length}</span>}</header>
      <p className="where">{t('book.hint')}</p>
      {shown.length > 0 && (
        <ul className="thumbs">
          {shown.map(p => (
            <li key={p.id} className={`thumb ${p.status}`}>
              <button type="button" onClick={() => p.url && setBig({ id: p.id, status: 'done', view: p.url })} aria-label={t('scan.photo', { n: number(p.id) })}>
                {p.url ? <img src={p.url} alt="" /> : <Icon name={p.status === 'failed' ? 'alert' : 'images'} size={24} />}
              </button>
              <span className="nr num">{number(p.id)}</span>
              {p.status !== 'reading' && <button type="button" className="drop" onClick={() => drop(p, number(p.id))} aria-label={`${t('scan.remove')} ${number(p.id)}`} title={t('scan.remove')}><Icon name="cross" size={14} /></button>}
            </li>
          ))}
        </ul>
      )}
      {busy > 0 && <p className="scan-state" role="status"><span className="spinner" />{t('scan.reading', { n: shown.length - busy + 1, of: shown.length })}</p>}
      {shown.map(p => p.status === 'failed' && (
        <p key={p.id} className="warn"><Icon name="alert" size={18} /><span><b>{t('scan.photo', { n: number(p.id) })}<Colon /></b> {t('scan.failed')}</span>{p.file && <button type="button" className="link" onClick={() => void read(p.id, p.file!)}>{t('scan.retry')}</button>}</p>
      ))}
      {book.length > 0 ? <>
        <h3>{t('book.entries')}</h3>
        <ol className="book-list">{book.map(({ e, i }) => (
          <li key={i} className={e.unsure ? 'unsure' : undefined}>
            <button type="button" className={`num date date-edit${e.date ? '' : ' none'}`} aria-expanded={editing === i} aria-label={`${t('book.editDate')}: ${doseDate({ dates: e.date ? [e.date] : [], precision: e.precision }, t)}`} title={t('book.editDate')} onClick={() => setEditing(editing === i ? undefined : i)}>{doseDate({ dates: e.date ? [e.date] : [], precision: e.precision }, t)}<Icon name="pencil" size={14} /></button>
            <span className="vac"><b>{e.label || t('entry.unreadable')}</b>{names(e) && <small>{names(e)}</small>}</span>
            <span className="src">{e.photo ? t('scan.photo', { n: number(e.photo) }) : t('book.typed')}{e.unsure && <em>{t('entry.uncertain')}</em>}</span>
            <button type="button" className="remove" onClick={() => { setEditing(undefined); change(x => ({ ...x, book: (x.book ?? []).filter((_, j) => j !== i) })) }} aria-label={`${t('diary.remove')}: ${e.label}`} title={t('diary.remove')}><Icon name="trash" size={18} /></button>
            {editing === i && <DateEdit e={e} onSave={x => { change(y => ({ ...y, book: (y.book ?? []).map((z, j) => (j === i ? { ...z, ...x } : z)) })); setEditing(undefined) }} onClose={() => setEditing(undefined)} />}
          </li>
        ))}</ol>
        <p className="where">{t(unsure ? 'book.checkUnsure' : 'book.check', { n: unsure })}</p>
      </> : shown.some(p => p.status === 'done') && !busy && <p className="where">{t('book.none')}</p>}
      {adding
        ? <AddEntry onAdd={e => change(x => ({ ...x, book: [...(x.book ?? []), e] }))} onClose={() => setAdding(false)} />
        : <button type="button" className="add-entry" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{t('entries.add')}</button>}
      {reader
        ? <PickPhotos onFiles={files => void add(files)} className="button add-pages" disabled={busy > 0}><Icon name="camera" size={20} />{t(shown.length ? 'scan.add' : 'book.add')}</PickPhotos>
        : <p className="warn"><Icon name="alert" size={18} /><span>{t('book.noReader')}</span></p>}
      <p className="where">{t('book.private')}{shown.length > 0 && ` ${t(kept ? 'book.kept' : 'book.draft')}`}</p>
      {big && <Big photo={big} onClose={() => setBig(undefined)} />}
    </section>
  )
}

/** The date as the person would type it, at the precision the entry has. */
const asTyped = (e: BookEntry) => (!e.date ? '' : e.precision === 'year' ? e.date.slice(0, 4) : e.precision === 'month' ? `${e.date.slice(5, 7)}.${e.date.slice(0, 4)}` : fmt(e.date))

/** A date the photo did not give (or gave wrong), typed in by the person. The entry stays as read otherwise; the pharmacy still compares it with the booklet. */
function DateEdit({ e, onSave, onClose }: { e: BookEntry; onSave: (x: Pick<BookEntry, 'date' | 'precision'>) => void; onClose: () => void }) {
  const { t } = useText(), [date, setDate] = useState(() => asTyped(e)), [bad, setBad] = useState(false)
  return (
    <form className="date-form" onSubmit={ev => {
      ev.preventDefault()
      const x = typedDate(date, '1900-01-01', TODAY)
      if (!x) return setBad(true)
      onSave({ date: x.dates[0], precision: x.precision === 'range' ? 'year' : x.precision })
    }}>
      <input className="num" value={date} placeholder={t('entry.dateHint')} autoFocus autoComplete="off" aria-label={t('entry.date')} aria-invalid={bad || undefined} onChange={ev => { setDate(ev.target.value); setBad(false) }} />
      <button type="submit" className="primary">{t('save')}</button>
      <button type="button" onClick={onClose}>{t('close')}</button>
      {bad && <p className="bad">{t('book.badDate')}</p>}
    </form>
  )
}

/** A vaccination the photos missed, typed in by the person. photo 0 marks it as typed, not read; the pharmacy still compares it with the booklet. */
function AddEntry({ onAdd, onClose }: { onAdd: (e: BookEntry) => void; onClose: () => void }) {
  const { t } = useText(), id = useId(), [date, setDate] = useState(''), [vac, setVac] = useState(''), [bad, setBad] = useState('')
  return (
    <form className="editor add" onSubmit={ev => {
      ev.preventDefault()
      const x = typedDate(date, '1900-01-01', TODAY), y = vaccineFromText(vac)
      if (!x) return setBad('date')
      if (!y) return setBad('vac')
      onAdd({ label: y.label, antigens: y.antigens, date: x.dates[0], precision: x.precision === 'range' ? 'year' : x.precision, photo: 0 })
      setDate(''); setVac(''); setBad('')
      ;(document.getElementById(`${id}d`) as HTMLInputElement | null)?.focus()
    }}>
      <label htmlFor={`${id}d`}>{t('entry.date')}</label>
      <input id={`${id}d`} className="num" value={date} placeholder={t('entry.dateHint')} autoFocus autoComplete="off" aria-invalid={bad === 'date' || undefined} onChange={ev => { setDate(ev.target.value); setBad('') }} />
      {bad === 'date' && <p className="bad">{t('book.badDate')}</p>}
      <label htmlFor={`${id}v`}>{t('entry.vaccine')}</label>
      <VaccineInput id={`${id}v`} value={vac} bad={bad === 'vac'} onChange={x => { setVac(x); setBad('') }} />
      {bad === 'vac' && <p className="bad">{t('entry.badVaccine')}</p>}
      <div className="buttons"><button type="submit" className="primary">{t('entries.add')}</button><button type="button" onClick={onClose}>{t('close')}</button></div>
    </form>
  )
}
