/** For the person at home or on the way: the nearest pharmacy where the canton allows this vaccination. Works as a list even without the map. */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { GeoJSONSource, Map as MapLibre, Marker } from 'maplibre-gl'
import raw from '../data/generated/pharmacies.json'
import places from '../data/generated/places.json'
import { CANTON, GROUPS, type Canton, type GroupId } from '../engine/index.ts'
import type { State } from './state.ts'
import { lastHand } from './hand.ts'
import { clock, openAt, parseHours, weekday, type Week } from './hours.ts'
import { useText, type Text } from './text.tsx'
import { Icon } from './icons.tsx'

interface Pharmacy { id: string; n: string; lat: number; lon: number; c: Canton; s?: string; p: string; approx?: number; h?: string; t?: string; w?: string; wc?: number }
interface Point { lat: number; lon: number }
interface Near extends Point { label: string; canton: Canton; here?: boolean }
type Place = [string, string, Canton, number, number]
const ALL = (raw as unknown as { items: Pharmacy[]; date: string }).items, BY_ID = new Map(ALL.map(p => [p.id, p]))
const PLACES = places as unknown as Place[]
const WEEK = new Map<string, Week | undefined>()
const weekOf = (p: Pharmacy) => { if (p.h && !WEEK.has(p.id)) WEEK.set(p.id, parseHours(p.h)); return WEEK.get(p.id) }

const km = (a: Point, b: Point) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371 }
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const FOLDED = PLACES.map(p => fold(p[1]))
const around = (p: Point) => ALL.reduce((n, x) => n + (km(p, x) < 0.8 ? 1 : 0), 0)
function suggest(text: string): Near[] {
  const q = fold(text.replace(/^\s*(\d{4})\s+.*$/, '$1')), hits: { i: number; rank: number }[] = []
  if (q.length < 2) return []
  PLACES.forEach(([zip, name], i) => {
    const rank = /^\d/.test(q) ? (zip.startsWith(q) ? 0 : 9) : FOLDED[i] === q ? 0 : FOLDED[i].startsWith(q) ? 1 : FOLDED[i].includes(' ' + q) ? 2 : 9
    if (rank < 9) hits.push({ i, rank: rank * 1000 + name.length + Number(zip) / 1e5 })
  })
  hits.sort((a, b) => a.rank - b.rank)
  const near = (i: number, label: string): Near => ({ label, canton: PLACES[i][2], lat: PLACES[i][3], lon: PLACES[i][4] })
  const out: Near[] = []
  // a town with many postcodes is offered as a whole first; its middle is where most pharmacies are
  if (!/^\d/.test(q)) for (const name of [...new Set(hits.map(h => `${PLACES[h.i][1]}|${PLACES[h.i][2]}`))].slice(0, 4)) {
    const all = hits.filter(h => `${PLACES[h.i][1]}|${PLACES[h.i][2]}` === name)
    if (all.length > 1) out.push(near(all.map(h => ({ h, n: around({ lat: PLACES[h.i][3], lon: PLACES[h.i][4] }) })).sort((a, b) => b.n - a.n)[0].h.i, name.split('|')[0]))
  }
  return [...out, ...hits.slice(0, 7).map(h => near(h.i, `${PLACES[h.i][0]} ${PLACES[h.i][1]}`))].slice(0, 7)
}
const nearestPlace = (p: Point) => PLACES.reduce((best, x) => { const d = km(p, { lat: x[3], lon: x[4] }); return d < best.d ? { d, x } : best }, { d: Infinity, x: PLACES[0] }).x
const wantOf = (hash: string) => { const v = new URLSearchParams(hash.split('?')[1]).get('v'); return GROUPS.find(g => g === v) }
const allowed = (p: Pharmacy, g?: GroupId) => (g ? CANTON[p.c].rules[g].allowed : 'yes')
const inSwitzerland = (p: Point) => p.lat > 45.75 && p.lat < 47.9 && p.lon > 5.85 && p.lon < 10.6

export default function Finder({ hash, s }: { hash: string; s: State }) {
  const x = useText(), { t, canton, short } = x, id = useId()
  const [want, setWant] = useState(() => wantOf(hash)), [near, setNear] = useState<Near>(), [only, setOnly] = useState(true), [openOnly, setOpenOnly] = useState(false)
  const [sel, setSel] = useState<{ id: string; from: 'map' | 'list' }>(), [count, setCount] = useState(12), [mapFailed, setMapFailed] = useState(false), [minute, setMinute] = useState(() => new Date())
  useEffect(() => { const w = wantOf(hash); if (w) setWant(w) }, [hash])
  useEffect(() => { const i = setInterval(() => setMinute(new Date()), 60_000); return () => clearInterval(i) }, [])
  const choose = (n: Near) => { setNear(n); setSel(undefined); setCount(12) }

  const shown = useMemo(() => ALL.filter(p => {
    if (only && allowed(p, want) === 'no') return false
    if (!openOnly) return true
    const w = weekOf(p)
    return !!w && openAt(w, minute).open
  }), [want, only, openOnly, minute])
  const list = useMemo(() => (near ? shown.map(p => ({ p, d: km(near, p) as number | undefined })).sort((a, b) => a.d! - b.d!) : []), [shown, near])
  const first = sel?.from === 'map' ? BY_ID.get(sel.id) : undefined
  const rows = [...(first ? [{ p: first, d: near && km(near, first) }] : []), ...list.slice(0, count).filter(r => r.p !== first)]
  const rule = want && near ? CANTON[near.canton].rules[want] : undefined

  return (
    <main className="finder">
      <div className="find-side">
        {lastHand() && <a className="link" href={`#/p/${lastHand()!.code}`}><Icon name="back" size={18} />{t('find.back')}</a>}
        <h1>{t('find.title')}</h1>
        <div className="find-form">
          <div><label htmlFor={`${id}v`}>{t('find.which')}</label>
            <select id={`${id}v`} value={want ?? ''} onChange={e => { setWant((e.target.value || undefined) as GroupId | undefined); setSel(undefined) }}>
              <option value="">{t('find.any')}</option>
              {GROUPS.map(g => <option key={g} value={g}>{short(g)}</option>)}
            </select></div>
          <PlaceBox near={near} onNear={choose} />
        </div>
        <div className="find-filter">
          <label className="tick"><input type="checkbox" checked={openOnly} onChange={e => setOpenOnly(e.target.checked)} />{t('find.openNow')}</label>
          {want && <label className="tick"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} />{t('find.onlyAllowed')}</label>}
        </div>
        {rule && near && (
          <p className={`find-rule ${rule.allowed}`}>
            <Icon name={rule.allowed === 'yes' ? 'check' : 'alert'} size={18} />
            <span>{t(rule.allowed === 'yes' ? 'find.allowed' : rule.allowed === 'followup' ? 'find.followup' : 'find.notAllowed', { canton: canton(near.canton) })}{rule.minAge ? `, ${t('find.minAge', { n: rule.minAge })}` : ''}. <a href={rule.url || undefined} target="_blank" rel="noreferrer">{t('find.source')}</a></span>
          </p>
        )}
      </div>
      <div className="find-map">
        <MapView near={near} shown={shown} want={want} sel={sel?.id} focus={sel?.from === 'list' ? sel.id : undefined} onSelect={i => setSel({ id: i, from: 'map' })} onFail={() => setMapFailed(true)}
          onPoint={p => { if (!inSwitzerland(p)) return; const n = nearestPlace(p); choose({ ...p, label: `${n[0]} ${n[1]}`, canton: n[2], here: true }) }} />
      </div>
      <div className="find-list">
        {mapFailed && <p className="warn"><Icon name="alert" size={18} /><span>{t('find.mapFail')}</span></p>}
        {!near && !first && <p className="find-start">{t('find.start')}</p>}
        {near && <h2>{t('find.near', { place: near.label })}</h2>}
        {near && !list.length && <p>{t('find.none')}</p>}
        <ol>{rows.map(({ p, d }) => <Card key={p.id} p={p} d={d} want={want} home={near?.canton} now={minute} open={sel?.id === p.id} x={x} onSelect={() => setSel(sel?.id === p.id ? undefined : { id: p.id, from: 'list' })} />)}</ol>
        {near && list.length > count && <button type="button" onClick={() => setCount(count + 12)}>{t('find.more')}</button>}
        <p className="warn"><Icon name="call" size={18} /><span>{t('find.stock')} <a href={`https://ihre-apotheke.ch/${x.lang === 'fr' ? 'fr' : 'de'}`} target="_blank" rel="noreferrer">{t('find.services')}</a></span></p>
        <p className="where">{t('find.data', { date: (raw as { date: string }).date.split('-').reverse().join('.') })} {t('find.private')}</p>
      </div>
    </main>
  )
}

/** Postcode or town with suggestions, or the position of the device where the browser allows it. */
function PlaceBox({ near, onNear }: { near?: Near; onNear: (n: Near) => void }) {
  const { t } = useText(), id = useId(), [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), [geo, setGeo] = useState<'busy' | 'failed'>()
  const list = useMemo(() => (open ? suggest(text) : []), [text, open])
  useEffect(() => { if (near) { setText(near.label); setOpen(false) } }, [near])
  const take = (n?: Near) => { if (n) { setOpen(false); setText(n.label); onNear(n) } }
  const locate = () => {
    setGeo('busy')
    navigator.geolocation.getCurrentPosition(p => {
      const here = { lat: p.coords.latitude, lon: p.coords.longitude }
      if (!inSwitzerland(here)) { setGeo('failed'); return }
      const n = nearestPlace(here)
      setGeo(undefined); onNear({ ...here, label: `${n[0]} ${n[1]}`, canton: n[2], here: true })
    }, () => setGeo('failed'), { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 })
  }
  return (
    <div className="place">
      <label htmlFor={id}>{t('find.place')}</label>
      <div className="place-line">
        <input id={id} value={text} autoComplete="off" role="combobox" aria-expanded={list.length > 0} aria-controls={`${id}l`} aria-activedescendant={list.length ? `${id}o${at}` : undefined} placeholder="8001 Zürich"
          onChange={e => { setText(e.target.value); setOpen(true); setAt(0) }} onFocus={e => e.target.select()} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown' && list.length) { setAt((at + 1) % list.length); e.preventDefault() } else if (e.key === 'ArrowUp' && list.length) { setAt((at + list.length - 1) % list.length); e.preventDefault() }
            else if (e.key === 'Enter') { take(list[at] ?? suggest(text)[0]); e.currentTarget.blur() } else if (e.key === 'Escape') setOpen(false)
          }} />
        {isSecureContext && 'geolocation' in navigator && <button type="button" onClick={locate} disabled={geo === 'busy'}>{geo === 'busy' ? <span className="spinner" /> : <Icon name="target" size={18} />}{t('find.here')}</button>}
        {list.length > 0 && <ul className="options" id={`${id}l`} role="listbox">{list.map((n, i) => <li key={n.label + i} id={`${id}o${i}`} role="option" aria-selected={i === at} onPointerDown={e => { e.preventDefault(); take(n) }}>{n.label} <small>{n.canton}</small></li>)}</ul>}
      </div>
      {geo === 'failed' && <p className="bad">{t('find.noLocation')}</p>}
    </div>
  )
}

const distance = (d: number, { t, num }: Text) => (d < 0.95 ? t('find.m', { n: Math.max(50, Math.round(d * 20) * 50) }) : t('find.km', { n: num(d, d < 10 ? 1 : 0) }))
function Card({ p, d, want, home, now, open, x, onSelect }: { p: Pharmacy; d?: number; want?: GroupId; home?: Canton; now: Date; open: boolean; x: Text; onSelect: () => void }) {
  const { t, canton, lang } = x, ref = useRef<HTMLLIElement>(null), week = weekOf(p), state = week && openAt(week, now), today = (now.getDay() + 6) % 7, rule = want && CANTON[p.c].rules[want]
  useEffect(() => { if (open) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [open])
  const opens = state && !state.open && state.at !== undefined ? t('find.opens', { t: `${state.in ? weekday((today + state.in) % 7, lang) + ' ' : ''}${clock(state.at)}` }) : ''
  return (
    <li ref={ref} className={`shop${open ? ' is-open' : ''}`}>
      <button type="button" className="shop-top" aria-expanded={open} onClick={onSelect}><b>{p.n}</b>{d !== undefined && <span className="num">{distance(d, x)}</span>}</button>
      <p>{p.s ? `${p.s}, ${p.p}` : p.p}{p.approx && !p.s ? <small> ({t('find.approx')})</small> : null}</p>
      <p className={state?.open ? 'open-now' : 'where'}>{!p.h ? t('find.noHours') : !state ? p.h : state.open ? t('find.openUntil', { t: clock(state.at!) }) : [t('find.closed'), opens].filter(Boolean).join(', ')}</p>
      {rule && p.c !== home && <p className={`find-rule ${rule.allowed}`}><span>{t(rule.allowed === 'yes' ? 'find.allowed' : rule.allowed === 'followup' ? 'find.followup' : 'find.notAllowed', { canton: canton(p.c) })}{rule.minAge ? `, ${t('find.minAge', { n: rule.minAge })}` : ''}</span></p>}
      {open && week && <table className="week num"><tbody>{week.map((spans, i) => <tr key={i} className={i === today ? 'today' : undefined}><th scope="row">{weekday(i, lang, 'long')}</th><td>{spans.length ? spans.map(([a, b]) => `${clock(a)}–${b === 1440 ? '24:00' : clock(b)}`).join(', ') : t('find.closed')}</td></tr>)}</tbody></table>}
      {open && p.wc ? <p className="where">{t('find.wheel')}</p> : null}
      <div className="shop-do">
        {p.t && <a className="button" href={`tel:${p.t.split(';')[0].replace(/[^\d+]/g, '')}`}><Icon name="call" size={18} />{open ? p.t.split(';')[0] : t('find.call')}</a>}
        <a className="button" href={/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.n)}` : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`} target="_blank" rel="noreferrer"><Icon name="pin" size={18} />{t('find.route')}</a>
        {p.w && <a className="button" href={/^https?:/i.test(p.w) ? p.w : `https://${p.w}`} target="_blank" rel="noreferrer"><Icon name="out" size={18} />{t('find.web')}</a>}
      </div>
    </li>
  )
}

// ---- map -------------------------------------------------------------------------------------------------
const STYLE = 'https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json'
const COLOR = { petrol: '#174e68', ink: '#142f3e', gold: '#ffdf90', mute: '#8fa1aa' }
const features = (list: Pharmacy[], want?: GroupId) => ({ type: 'FeatureCollection' as const, features: list.map(p => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] }, properties: { id: p.id, ok: allowed(p, want) } })) })

function MapView({ near, shown, want, sel, focus, onSelect, onPoint, onFail }: { near?: Near; shown: Pharmacy[]; want?: GroupId; sel?: string; focus?: string; onSelect: (id: string) => void; onPoint: (p: Point) => void; onFail: () => void }) {
  const { t } = useText(), box = useRef<HTMLDivElement>(null), map = useRef<MapLibre>(undefined), pin = useRef<Marker>(undefined), [ready, setReady] = useState(false)
  const call = useRef({ onSelect, onPoint, onFail }), lib = useRef<typeof import('maplibre-gl')>(undefined)
  call.current = { onSelect, onPoint, onFail }
  useEffect(() => {
    let gone = false, timer = 0
    void (async () => {
      try {
        const [m, worker] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'), import('maplibre-gl/dist/maplibre-gl.css')])
        m.setWorkerUrl(worker.default)
        if (gone || !box.current) return
        lib.current = m
        const M = new m.Map({ container: box.current, style: STYLE, center: [8.23, 46.8], zoom: 6.6, minZoom: 5.5, maxZoom: 18, dragRotate: false, pitchWithRotate: false, attributionControl: { compact: true, customAttribution: '© OpenStreetMap' } })
        map.current = M
        M.touchZoomRotate.disableRotation()
        M.addControl(new m.NavigationControl({ showCompass: false }), 'top-right')
        timer = window.setTimeout(() => { if (!M.getSource('shops')) call.current.onFail() }, 12_000)
        M.on('load', () => {
          M.addSource('shops', { type: 'geojson', data: features([]), cluster: true, clusterRadius: 44, clusterMaxZoom: 13 })
          M.addLayer({ id: 'cluster', type: 'circle', source: 'shops', filter: ['has', 'point_count'], paint: { 'circle-color': COLOR.petrol, 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 50, 24, 200, 30], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } })
          M.addLayer({ id: 'cluster-n', type: 'symbol', source: 'shops', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count'], 'text-font': ['Frutiger Neue Condensed Bold'], 'text-size': 15, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } })
          M.addLayer({ id: 'shop', type: 'circle', source: 'shops', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': ['match', ['get', 'ok'], 'yes', COLOR.petrol, 'followup', COLOR.gold, '#fff'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 6, 15, 9], 'circle-stroke-width': 2.5, 'circle-stroke-color': ['match', ['get', 'ok'], 'yes', '#fff', 'followup', COLOR.petrol, COLOR.mute] } })
          M.addLayer({ id: 'shop-sel', type: 'circle', source: 'shops', filter: ['==', ['get', 'id'], ''], paint: { 'circle-color': COLOR.gold, 'circle-radius': 12, 'circle-stroke-width': 4, 'circle-stroke-color': COLOR.ink } })
          setReady(true)
        })
        M.on('click', async e => {
          const r = 14, hit = M.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: M.getLayer('shop') ? ['shop', 'cluster'] : [] })
          const shop = hit.find(h => h.layer.id === 'shop'), group = hit.find(h => h.layer.id === 'cluster')
          if (shop) call.current.onSelect(String(shop.properties.id))
          else if (group) { const z = await (M.getSource('shops') as GeoJSONSource).getClusterExpansionZoom(Number(group.properties.cluster_id)); M.easeTo({ center: (group.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom: z + 0.3 }) }
          else call.current.onPoint({ lat: e.lngLat.lat, lon: e.lngLat.lng })
        })
        for (const l of ['shop', 'cluster']) { M.on('mouseenter', l, () => { M.getCanvas().style.cursor = 'pointer' }); M.on('mouseleave', l, () => { M.getCanvas().style.cursor = '' }) }
      } catch (e) { console.warn('map', e); if (!gone) call.current.onFail() }
    })()
    return () => { gone = true; clearTimeout(timer); map.current?.remove(); map.current = undefined }
  }, [])
  useEffect(() => { if (ready) (map.current?.getSource('shops') as GeoJSONSource | undefined)?.setData(features(shown, want)) }, [ready, shown, want])
  useEffect(() => { if (ready) map.current?.setFilter('shop-sel', ['==', ['get', 'id'], sel ?? '']) }, [ready, sel])
  useEffect(() => {
    const M = map.current, m = lib.current
    if (!ready || !M || !m || !near) return
    pin.current?.remove()
    pin.current = new m.Marker({ color: '#93370f' }).setLngLat([near.lon, near.lat]).addTo(M)
    const b = new m.LngLatBounds([near.lon, near.lat], [near.lon, near.lat])
    for (const p of [...shown].sort((a, c) => km(near, a) - km(near, c)).slice(0, 5)) b.extend([p.lon, p.lat])
    M.fitBounds(b, { padding: 56, maxZoom: 15.2, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900 })
  // the view follows the chosen place, not every change of a filter
  }, [ready, near])
  useEffect(() => { const p = focus && BY_ID.get(focus); if (ready && p) map.current?.easeTo({ center: [p.lon, p.lat], zoom: Math.max(14.4, map.current.getZoom()) }) }, [ready, focus])
  return <div ref={box} className="map" role="region" aria-label={t('find.map')} />
}
