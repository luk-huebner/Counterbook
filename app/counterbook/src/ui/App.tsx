import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { LANGS } from '../engine/index.ts'
import { initial, reduce, remember, view, type Photo } from './state.ts'
import { readPhoto, samplePhoto, status, type Status } from './net.ts'
import { matching, prepare } from './photo.ts'
import { LangContext, textFor } from './text.tsx'
import { CantonSelect } from './Person.tsx'
import { Icon, Mark } from './icons.tsx'
import { Start } from './Start.tsx'
import { Sheet } from './Sheet.tsx'
import { HandPage } from './Handout.tsx'
import { Check } from './Check.tsx'
import { DiaryPage } from './Diary.tsx'
import { lastHand, rememberHand } from './hand.ts'
import { CUSTOMER_CHECK } from './flags.ts'
import { birthFor, unpackIntake } from './intake.ts'
import { bookDose, phoneDose } from './diary.ts'

const Finder = lazy(() => import('./Finder.tsx'))

function useHash() {
  const [hash, set] = useState(location.hash)
  useEffect(() => { const f = () => { set(location.hash); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return hash
}

let nextPhoto = 0
export function App() {
  const hash = useHash()
  // a second sheet opened in the same tab is read anew
  return hash.startsWith('#/p/') ? <HandPage key={hash} code={hash.slice(4)} /> : <Main hash={hash} />
}

function Main({ hash }: { hash: string }) {
  const [s, dispatch] = useReducer(reduce, undefined, () => { const x = initial(), hand = lastHand(); return hand ? { ...x, lang: hand.lang } : x }), [net, setNet] = useState<Status | 'key' | 'offline'>()
  const v = useMemo(() => view(s), [s]), { t } = textFor(s.lang), map = hash.startsWith('#/map'), guest = lastHand() // opened from a patient's sheet
  // without the customer check, its old links open the customer's profile
  const check = CUSTOMER_CHECK && hash.startsWith('#/check'), me = hash.startsWith('#/me') || (!CUSTOMER_CHECK && hash.startsWith('#/check')), customer = check || me, fromCheck = map && /[?&]c=1(&|$)/.test(hash), intake = hash.startsWith('#/c/'), [bad, setBad] = useState(false)
  useEffect(() => { void status().then(setNet) }, [s.screen])
  useEffect(() => { document.documentElement.lang = s.lang; document.title = map ? t('find.title') : check ? t('check.title') : me ? t(CUSTOMER_CHECK ? 'hand.title' : 'me.title') : t('app'); if (guest) rememberHand(guest.code, s.lang); else remember('lang', s.lang) }, [s.lang, map, check, me])
  // the customer's code from the check: the answers come with the link, nothing was sent anywhere
  useEffect(() => {
    if (!intake) return
    let off = false
    setBad(false)
    void unpackIntake(hash.slice(4)).then(x => {
      if (off) return
      if (!x) { setBad(true); return }
      dispatch({ do: 'intake', value: { birth: birthFor(x.age, s.visit), sex: x.sex, residence: x.canton, facts: x.facts, focus: x.want, doses: [...(x.doses?.filter(d => d.date <= s.visit).map(phoneDose) ?? []), ...(x.book?.map(bookDose) ?? [])], ...(x.trip ? { trip: x.trip } : {}), firstName: x.firstName, name: x.name } })
      location.replace('#/')
    })
    return () => { off = true }
  }, [hash])
  useEffect(() => { remember('canton', s.pharmacy) }, [s.pharmacy])

  const here = useRef(s.photos)
  here.current = s.photos
  const read = useCallback(async (id: number, blob: Blob) => {
    try {
      const upright = await prepare(blob), raw = await readPhoto(upright)
      const view = await matching(upright, raw.angle, raw.width, raw.height)
      if (!here.current.some(p => p.id === id)) { if (view) URL.revokeObjectURL(view); return } // removed in the meantime
      dispatch({ do: 'photo', id, value: { status: 'done', raw, view, blob: undefined }, now: performance.now() })
    } catch (e) {
      console.warn('photo not read', e)
      dispatch({ do: 'photo', id, value: { status: 'failed' }, now: performance.now() })
      void status().then(setNet)
    }
  }, [])
  const add = useCallback(async (blobs: Blob[]) => {
    const photos: Photo[] = blobs.map(blob => ({ id: nextPhoto++, status: 'reading', blob }))
    dispatch({ do: 'photos', photos, now: performance.now() })
    here.current = [...here.current, ...photos]
    scrollTo(0, 0)
    // three at a time, so that a phone does not run out of memory
    const queue = [...photos], work = async () => { for (let p = queue.shift(); p; p = queue.shift()) await read(p.id, p.blob!) }
    await Promise.all([work(), work(), work()])
  }, [read])
  const samples = useCallback(async (names: string[]) => { try { await add(await Promise.all(names.map(samplePhoto))) } catch { void status().then(setNet) } }, [add])
  const retry = useCallback((p: Photo) => { dispatch({ do: 'photo', id: p.id, value: { status: 'reading' }, now: performance.now() }); if (p.blob) void read(p.id, p.blob) }, [read])
  const set = (value: Partial<typeof s>) => dispatch({ do: 'set', value })

  return (
    <LangContext.Provider value={s.lang}>
      <header className="top">
        <a className="brand" href="#/"><Mark />{t('app')}</a>
        {customer || guest || fromCheck
          ? CUSTOMER_CHECK
            ? <nav><a href="#/check" aria-current={check ? 'page' : undefined}>{t('check.title')}</a><a href="#/me" aria-current={me ? 'page' : undefined}>{t('hand.title')}</a></nav>
            : <nav><a href="#/me" aria-current={me ? 'page' : undefined}>{t('me.title')}</a><a href="#/map?c=1" aria-current={map ? 'page' : undefined}>{t('nav.find')}</a></nav>
          : <nav><a href="#/" aria-current={!map ? 'page' : undefined}>{t('nav.counter')}</a><a href="#/map" aria-current={map ? 'page' : undefined}>{t('nav.find')}</a></nav>}
        <div className="langs" role="group" aria-label="Sprache / Langue">{LANGS.map(l => <button key={l} type="button" aria-pressed={s.lang === l} onClick={() => set({ lang: l })}>{l.toUpperCase()}</button>)}</div>
      </header>
      {!map && !customer && !intake && (
        <div className="bar">
          <label><span className="bar-label">{t('pharmacy')}</span> <CantonSelect value={s.pharmacy} onChange={c => c && set({ pharmacy: c })} /></label>
          <label><span className="bar-label">{t('visit')}</span> <input type="date" className="num" value={s.visit} min="2026-01-01" max="2027-12-31" onChange={e => /^20\d\d-\d\d-\d\d$/.test(e.target.value) && set({ visit: e.target.value })} /></label>
          {s.screen === 'sheet' && <button type="button" className="new" title={t('newPersonHint')} aria-label={t('newPerson')} onClick={() => { dispatch({ do: 'new' }); scrollTo(0, 0) }}><Icon name="plus" size={20} /><span className="long">{t('newPerson')}</span></button>}
        </div>
      )}
      {map ? <Suspense fallback={<p className="wait"><span className="spinner" /></p>}><Finder hash={hash} s={s} /></Suspense>
        : check ? <Check pharmacy={s.pharmacy} lan={typeof net === 'object' ? net.lan : []} access={typeof net === 'object' ? net.key : ''} />
        : me ? <DiaryPage lan={typeof net === 'object' ? net.lan : []} access={typeof net === 'object' ? net.key : ''} reader={typeof net === 'object' && net.reader} />
        : intake ? (bad ? <main className="start"><p className="warn"><Icon name="alert" size={18} /><span>{t('intake.bad')}</span></p><a className="button" href="#/">{t('back')}</a></main> : <p className="wait"><span className="spinner" /></p>)
        : s.screen === 'start' ? <Start s={s} dispatch={dispatch} net={net} onFiles={add} onSample={samples} />
          : <Sheet s={s} v={v} dispatch={dispatch} net={net} onFiles={add} onRetry={retry} />}
    </LangContext.Provider>
  )
}
