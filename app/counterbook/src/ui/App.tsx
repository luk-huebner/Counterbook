import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { LANGS } from '../engine/index.ts'
import { initial, reduce, remember, view, type Photo } from './state.ts'
import { readPhoto, samplePhoto, status, type Status } from './net.ts'
import { matching, prepare } from './photo.ts'
import { LangContext, textFor } from './text.tsx'
import { CantonSelect } from './Person.tsx'
import { Start } from './Start.tsx'
import { Sheet } from './Sheet.tsx'
import { HandPage } from './Handout.tsx'
import { lastHand, rememberHand } from './hand.ts'

const Finder = lazy(() => import('./Finder.tsx'))

function useHash() {
  const [hash, set] = useState(location.hash)
  useEffect(() => { const f = () => { set(location.hash); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return hash
}

let nextPhoto = 0
export function App() {
  const hash = useHash()
  return hash.startsWith('#/p/') ? <HandPage code={hash.slice(4)} /> : <Main hash={hash} />
}

function Main({ hash }: { hash: string }) {
  const [s, dispatch] = useReducer(reduce, undefined, () => { const x = initial(), hand = lastHand(); return hand ? { ...x, lang: hand.lang } : x }), [net, setNet] = useState<Status | 'key' | 'offline'>()
  const v = useMemo(() => view(s), [s]), { t } = textFor(s.lang), map = hash.startsWith('#/map'), guest = lastHand() // opened from a patient's sheet
  useEffect(() => { void status().then(setNet) }, [s.screen])
  useEffect(() => { document.documentElement.lang = s.lang; document.title = map ? t('find.title') : t('app'); if (guest) rememberHand(guest.code, s.lang); else remember('lang', s.lang) }, [s.lang, map])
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
        {guest ? <span className="brand">{t('app')}</span> : <a className="brand" href="#/">{t('app')}</a>}
        <nav hidden={!!guest}><a href="#/" aria-current={!map ? 'page' : undefined}>{t('nav.counter')}</a><a href="#/map" aria-current={map ? 'page' : undefined}>{t('nav.find')}</a></nav>
        <div className="langs" role="group" aria-label="Sprache / Langue">{LANGS.map(l => <button key={l} type="button" aria-pressed={s.lang === l} onClick={() => set({ lang: l })}>{l.toUpperCase()}</button>)}</div>
      </header>
      {!map && (
        <div className="bar">
          <label>{t('pharmacy')} <CantonSelect value={s.pharmacy} onChange={c => c && set({ pharmacy: c })} /></label>
          <label>{t('visit')} <input type="date" className="num" value={s.visit} min="2026-01-01" max="2027-12-31" onChange={e => /^20\d\d-\d\d-\d\d$/.test(e.target.value) && set({ visit: e.target.value })} /></label>
          {s.screen === 'sheet' && <button type="button" className="new" title={t('newPersonHint')} onClick={() => { dispatch({ do: 'new' }); scrollTo(0, 0) }}>{t('newPerson')}</button>}
        </div>
      )}
      {map ? <Suspense fallback={<p className="wait"><span className="spinner" /></p>}><Finder hash={hash} s={s} /></Suspense>
        : s.screen === 'start' ? <Start s={s} dispatch={dispatch} net={net} onFiles={add} onSample={samples} />
          : <Sheet s={s} v={v} dispatch={dispatch} net={net} onFiles={add} onRetry={retry} />}
    </LangContext.Provider>
  )
}
