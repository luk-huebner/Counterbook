import { useEffect, useRef, useState } from 'react'
import type { Photo } from './state.ts'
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
  const [big, setBig] = useState<Photo>(), keep = useRef(kept)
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
            <span className="num date">{doseDate({ dates: e.date ? [e.date] : [], precision: e.precision }, t)}</span>
            <span className="vac"><b>{e.label || t('entry.unreadable')}</b>{names(e) && <small>{names(e)}</small>}</span>
            <span className="src">{t('scan.photo', { n: number(e.photo) })}{e.unsure && <em>{t('entry.uncertain')}</em>}</span>
            <button type="button" className="remove" onClick={() => change(x => ({ ...x, book: (x.book ?? []).filter((_, j) => j !== i) }))} aria-label={`${t('diary.remove')}: ${e.label}`} title={t('diary.remove')}><Icon name="trash" size={18} /></button>
          </li>
        ))}</ol>
        <p className="where">{t(unsure ? 'book.checkUnsure' : 'book.check', { n: unsure })}</p>
      </> : shown.some(p => p.status === 'done') && !busy && <p className="where">{t('book.none')}</p>}
      {reader
        ? <PickPhotos onFiles={files => void add(files)} className="button add-pages" disabled={busy > 0}><Icon name="camera" size={20} />{t(shown.length ? 'scan.add' : 'book.add')}</PickPhotos>
        : <p className="warn"><Icon name="alert" size={18} /><span>{t('book.noReader')}</span></p>}
      <p className="where">{t('book.private')}{shown.length > 0 && ` ${t(kept ? 'book.kept' : 'book.draft')}`}</p>
      {big && <Big photo={big} onClose={() => setBig(undefined)} />}
    </section>
  )
}
