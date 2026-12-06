import { useMemo } from 'react'
import { fmt, type Iso } from '../engine/dates.ts'
import { TODAY, type Action, type State, type View } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { CiteLink, QuoteShort } from './About.tsx'
import { entriesOf, linesOf } from './history.ts'
import { countries, countryName, daysLeft, HEALTHYTRAVEL, KINDS, LENGTHS, POINTS, TRAVEL_PAY, type Trip, type TripKind, type TripLength } from './trip.ts'
import { BASIC, destination, had, pageOf, TRAVEL_READ, type Had, type Vax } from './destination.ts'

/**
 * What healthytravel.ch lists for the country, beside what the booklet shows so far. Facts from the page, in our words;
 * the page is one tap away and wins. On the phone it is information only: the pharmacy works out what is needed.
 */
export function Destination({ country, where, long, list, phone }: { country?: string; where?: string; long?: boolean; list: Had[]; phone?: boolean }) {
  const { t, lang } = useText()
  if (!country) return null
  const d = destination(country), place = countryName(country, lang)
  if (!d) return <p className="where dest-missing">{t('dest.missing')} <a href={HEALTHYTRAVEL} target="_blank" rel="noreferrer">healthytravel.ch</a></p>
  const so = (v: Vax) => {
    const h = had(v, list)
    return h.count ? [t('trip.doses', { n: h.count }), h.last && t('trip.last', { year: h.last.slice(0, 4) })].filter(Boolean).join(', ') : t('trip.noDose')
  }
  // short, for the longer lists: only what the booklet does show
  const brief = (v: Vax) => {
    const h = had(v, list)
    return h.count ? (h.last ? t('trip.last', { year: h.last.slice(0, 4) }) : t('trip.doses', { n: h.count })) : ''
  }
  const main = d.all.filter(v => !BASIC.includes(v)), basic = d.all.filter(v => BASIC.includes(v))
  const part = (v: Vax) => <>
    {d.part.includes(v) && <span className="part">{t('dest.part')}</span>}
    {d.entry.includes(v) && <span className="part rule">{t('dest.entryRule')}</span>}
  </>
  const listed = [...d.all, ...d.some], ruleOnly = d.entry.filter(v => !listed.includes(v))
  const regional = d.part.length > 0, place2 = where?.trim()
  const age = d.yf?.age && (['6m', '9m', '1y'] as const).find(a => a === d.yf!.age)
  const yf = d.yf && (
    <p className="yf-rule">
      <span>{t(`dest.yf.entry.${d.yf.entry}`)}{age ? ` (${t(`dest.age.${age}`)})` : ''}</span>
      <span>{t(`dest.yf.by.${d.yf.by}`)}<Colon /> {t(`dest.yf.rec.${d.yf.rec}`)}</span>
      {d.yf.entry !== 'none' && <small>{t('dest.yf.more')}</small>}
    </p>
  )
  const ihr = d.polioIhr && <p className={`ihr${long ? ' fits' : ''}`}>{t('dest.polioIhr')}</p>
  return (
    <div className="dest">
      <h3>{t('dest.title', { place })}</h3>
      <h4>{t('dest.all')}</h4>
      <ul className="dest-list">
        {main.map(v => (
          <li key={v} className={v === 'yf' ? 'yf' : undefined}>
            <div className="head"><b>{t(`vax.${v}`)}</b><span className="so num">{so(v)}</span></div>
            {part(v)}
            {v === 'yf' && yf}
            {v === 'polio' && ihr}
          </li>
        ))}
        {basic.length > 0 && (
          <li className="basic">
            <div className="head"><b>{t('dest.basic')}</b></div>
            <span className="so">{basic.map(v => (brief(v) ? `${t(`vax.${v}`)} (${brief(v)})` : t(`vax.${v}`))).join(' · ')}</span>
          </li>
        )}
      </ul>
      {!d.all.includes('yf') && d.yf && d.yf.entry !== 'none' && <div className="dest-yf"><b>{t('vax.yf')}</b>{yf}</div>}
      {!d.all.includes('polio') && ihr}
      {ruleOnly.map(v => <p key={v} className="dest-rule"><b>{t(`vax.${v}`)}</b> <span className="part rule">{t('dest.entryRule')}</span></p>)}
      {d.some.length > 0 && <>
        <h4>{t('dest.some')}</h4>
        <ul className="dest-some">{d.some.map(v => <li key={v}><b>{t(`vax.${v}`)}</b>{part(v)}{brief(v) && <span className="so num">{brief(v)}</span>}</li>)}</ul>
      </>}
      {regional && <p className="where dest-where"><Icon name="pin" size={16} />{place2 ? t('dest.partWhere', { where: place2 }) : t('dest.partAsk')}</p>}
      {d.malaria.length > 0 && !d.malaria.every(m => m === 'none') && (
        <p className="dest-malaria"><b>{t('dest.malaria')}<Colon /></b> {d.malaria.map(m => t(`dest.malaria.${m}`)).join(', ')}. {t('dest.malariaText')}</p>
      )}
      <a className="button go" href={pageOf(d, lang)} target="_blank" rel="noreferrer"><Icon name="out" size={18} />{t('dest.open', { place })}</a>
      <p className="where">{phone ? `${t('dest.byPhone', { date: fmt(TRAVEL_READ) })} ${t('dest.phone')}` : t('dest.by', { date: fmt(TRAVEL_READ) })}</p>
    </div>
  )
}

/** Country, where exactly, departure, length and how: the same on the customer's phone and at the counter. */
export function TripForm({ trip, onChange, today, id }: { trip: Trip; onChange: (t: Trip) => void; today: Iso; id: string }) {
  const { t, lang } = useText(), list = useMemo(() => countries(lang), [lang]), left = daysLeft(trip, today)
  const set = (x: Partial<Trip>) => onChange({ ...trip, ...x })
  return (
    <div className="trip-form">
      <div className="me-field">
        <label htmlFor={`${id}-c`}>{t('trip.country')}</label>
        <select id={`${id}-c`} value={trip.country ?? ''} onChange={e => set({ country: e.target.value || undefined })}>
          <option value="">{t('trip.pick')}</option>
          {list.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </div>
      <div className="me-field">
        <label htmlFor={`${id}-w`}>{t('trip.where')}</label>
        <input id={`${id}-w`} value={trip.where ?? ''} maxLength={120} autoComplete="off" placeholder={t('trip.wherePlace')} aria-invalid={!!trip.country && !trip.where?.trim() || undefined}
          onChange={e => set({ where: e.target.value || undefined })} />
        <small className="where">{t('trip.whereHint')}</small>
      </div>
      <div className="me-field">
        <label htmlFor={`${id}-l`}>{t('trip.leave')}</label>
        <div className="leave"><input id={`${id}-l`} type="date" className="num" value={trip.leave ?? ''} min={today} onChange={e => set({ leave: /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? e.target.value : undefined })} />
          {left !== undefined && <span className="num">{t('trip.inDays', { n: left })}</span>}</div>
      </div>
      <div className="me-field">
        <span id={`${id}-d`}>{t('trip.length')}</span>
        <div className="seg" role="group" aria-labelledby={`${id}-d`}>{LENGTHS.map(x => <button key={x} type="button" aria-pressed={trip.length === x} onClick={() => set({ length: trip.length === x ? undefined : x })}>{t(`trip.length.${x}`)}</button>)}</div>
      </div>
      <div className="me-field">
        <span id={`${id}-k`}>{t('trip.how')}</span>
        <div className="chips" role="group" aria-labelledby={`${id}-k`}>{KINDS.map(k => {
          const on = trip.kinds.includes(k)
          return <button key={k} type="button" className="chip" aria-pressed={on} onClick={() => set({ kinds: on ? trip.kinds.filter(x => x !== k) : [...trip.kinds, k] })}>{on && <Icon name="check" size={16} />}{t(`trip.kind.${k}`)}</button>
        })}</div>
      </div>
    </div>
  )
}

/**
 * The trip at the counter. The pharmacists asked for it: the country is not enough, where exactly in it matters.
 * What is recommended for a destination is on healthytravel.ch; the plan's own sentences about travellers stand
 * beside what the person said, with what the booklet shows so far. Nothing here decides.
 */
export function Travel({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t, lang } = useText(), trip = s.trip
  const set = (x: State['trip']) => dispatch({ do: 'set', value: { trip: x } })
  const entries = useMemo(() => entriesOf(v.rows, s.photos, v.result?.ignored), [v.rows, s.photos, v.result?.ignored])
  const lines = useMemo(() => linesOf(entries), [entries])
  const list = useMemo(() => entries.filter(e => !e.out).map(e => ({ label: e.dose.label, antigens: e.dose.antigens, date: e.dose.dates[0] })), [entries])
  if (trip === undefined || trip === 'no') return (
    <section className="card trip asking">
      <header><h2><Icon name="pin" />{t('trip.title')}</h2>{trip === 'no' && <span className="said">{t('trip.none')}</span>}</header>
      <div className="seg" role="group" aria-label={t('trip.title')}>
        <button type="button" aria-pressed={trip === 'no'} onClick={() => set(trip === 'no' ? undefined : 'no')}>{t('trip.noBtn')}</button>
        <button type="button" onClick={() => set({ kinds: [] })}>{t('trip.yes')}</button>
      </div>
    </section>
  )
  const left = daysLeft(trip, s.visit), place = trip.country && countryName(trip.country, lang)
  // what the person said that a sentence speaks of comes first
  const points = POINTS.map(x => ({ x, fits: x.fits(trip), line: x.disease && lines.find(l => l.disease === x.disease) })).sort((a, b) => (b.fits.length > 0 ? 1 : 0) - (a.fits.length > 0 ? 1 : 0))
  const said = (f: TripKind | TripLength) => (f === 'short' || f === 'weeks' || f === 'long' ? t(`trip.length.${f}`) : t(`trip.kind.${f}`))
  return (
    <section className="card trip">
      <header>
        <h2><Icon name="pin" />{place ? `${place}${trip.where?.trim() ? `: ${trip.where.trim()}` : ''}` : t('trip.title')}</h2>
        <button type="button" className="link" onClick={() => set('no')}>{t('trip.noBtn')}</button>
      </header>
      {trip.country && !trip.where?.trim() && <p className="warn"><Icon name="alert" size={18} /><span>{t('trip.whereMissing')}</span></p>}
      <TripForm id="trip" trip={trip} onChange={set} today={s.visit} />
      <div className="trip-check">
        <p><b>{t('trip.check')}{place && <> · {place}</>}</b><br />{t('trip.checkText')}<CiteLink id="travelEkrm" /></p>
        {!trip.country && <a className="button go" href={HEALTHYTRAVEL} target="_blank" rel="noreferrer"><Icon name="out" size={18} />{t('trip.open')}</a>}
        {left !== undefined && <p className="where">{t('trip.leaveIn', { date: fmt(trip.leave!), n: left })}</p>}
      </div>
      <Destination country={trip.country} where={trip.where} long={trip.length === 'long'} list={list} />
      <h3>{t('trip.plan')}</h3>
      <ul className="trip-points">{points.map(({ x, fits, line }) => (
        <li key={x.id} className={fits.length ? 'fits' : undefined}>
          <div className="head">
            <b>{t(`trip.point.${x.id}`)}</b>
            {x.disease && <span className="so num">{line && line.count ? [t('trip.doses', { n: line.count }), line.last && t('trip.last', { year: line.last.slice(0, 4) })].filter(Boolean).join(', ') : t('trip.noDose')}</span>}
          </div>
          {fits.length > 0 && <span className="fit">{t('trip.fits', { list: fits.map(said).join(', ') })}</span>}
          <details className="plan-says"><summary><Icon name="down" size={16} />{t('trip.says')}</summary>{x.passages.map(id => <p key={id} className="quote"><QuoteShort id={id} /></p>)}</details>
        </li>
      ))}</ul>
      <p className="trip-pay"><b>{t('trip.pay')}<Colon /></b> {TRAVEL_PAY.map(id => <span key={id} className="quote"><QuoteShort id={id} /></span>)}</p>
      <p className="where">{t('trip.decideText')}{lang !== 'de' && ` ${t('source.unofficial')}.`}</p>
    </section>
  )
}

/** The trip in the customer's own profile: entered at home, seen at the counter with the code. */
export function MyTrip({ trip, onChange, list }: { trip?: Trip; onChange: (t?: Trip) => void; list: Had[] }) {
  const { t } = useText()
  return (
    <section className="card me-card trip">
      <header><h2><Icon name="pin" />{t('trip.title')}</h2>{trip && <button type="button" className="link" onClick={() => onChange(undefined)}>{t('trip.noBtn')}</button>}</header>
      {trip ? <>
        <TripForm id="mytrip" trip={trip} onChange={onChange} today={TODAY} />
        <Destination country={trip.country} where={trip.where} long={trip.length === 'long'} list={list} phone />
        <p className="where">{t('trip.meCode')}</p>
      </> : <>
        <p className="where">{t('trip.meHint')}</p>
        <button type="button" className="add-trip" onClick={() => onChange({ kinds: [] })}><Icon name="plus" size={18} />{t('trip.meAdd')}</button>
      </>}
    </section>
  )
}
