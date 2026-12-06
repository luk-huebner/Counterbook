import { fmt, parts, type Iso } from '../engine/dates.ts'
import { PRODUCT_SOURCE } from '../data/products.ts'
import type { State, View } from './state.ts'
import { doseDate, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { diseasesOf, entriesOf, linesOf, productOf, type Entry, type From } from './history.ts'
import { labels, room } from './Charts.tsx'

const yearOf = (s: Iso) => { const [y, m, d] = parts(s); return y + (m - 1) / 12 + (d - 1) / 365 }

/**
 * The history from every booklet together, as the pharmacist would otherwise rebuild it by leafing through them:
 * per disease over the whole life, then every entry by date with where it stands, twins and old products named.
 */
export function Story({ s, v }: { s: State; v: View }) {
  const { t } = useText()
  const entries = entriesOf(v.rows, s.photos, v.result?.ignored), lines = linesOf(entries)
  if (!entries.length) return null
  const where = (f: From) => ('phone' in f ? (f.photo ? t('story.phonePhoto', { n: f.photo }) : f.proof ? t('story.phoneProof') : f.pharmacy ? t('story.phonePharmacy') : t('story.phone')) : 'photo' in f ? t('scan.photo', { n: f.photo }) : t('story.hand'))
  const froms = [...new Set(entries.map(e => where(e.from)))]
  const twins = new Map<string, Entry>()
  for (const l of lines) for (const x of l.shots) if (x.twin && !twins.has(x.entry.id)) twins.set(x.entry.id, x.twin)

  // the whole life, in decades: from birth or the first entry to today
  const now = yearOf(s.visit), first = Math.min(now, ...lines.flatMap(l => l.shots.map(x => yearOf(x.date))), v.birth ? yearOf(v.birth) : Infinity)
  const start = Math.floor(first / 10) * 10, at = (y: number) => Math.min(100, Math.max(0, ((y - start) / Math.max(now - start, 1)) * 100))
  const ticks = Array.from({ length: Math.floor((now - start) / 10) + 1 }, (_, i) => start + i * 10), named = labels(ticks, at, [100 - room(t('diary.today')), 100])
  const dated = entries.filter(e => e.dose.dates.length).sort((a, b) => (a.dose.dates[0] < b.dose.dates[0] ? -1 : a.dose.dates[0] > b.dose.dates[0] ? 1 : 0))
  const undated = entries.filter(e => !e.dose.dates.length)
  const names = (e: Entry) => diseasesOf(e.dose.antigens).map(d => t(`dis.${d}`)).join(', ')
  return (
    <section className="card story">
      <header><h2>{t('story.title')}</h2><p className="where">{t('story.from', { list: froms.join(', ') })}</p></header>
      {lines.length > 0 && <><div className="vz-chart">
        <div className="vz-axis" aria-hidden="true">
          {named.map(y => <span key={y} style={{ left: `${at(y)}%` }}>{y}</span>)}
          <em className="end" style={{ left: '100%' }}>{t('diary.today')}</em>
        </div>
        <ul>{lines.map(l => (
          <li key={l.disease} className="vz-row">
            <span className="vz-name"><b>{t(`dis.${l.disease}`)}</b><small className="num">{t('story.count', { n: l.count })}{l.last && ` · ${l.last.slice(0, 4)}`}</small></span>
            <span className="vz-track">
              {ticks.map(y => <i key={y} className="vz-grid" style={{ left: `${at(y)}%` }} />)}
              {l.shots.map((x, i) => (
                <i key={i} className={`vz-dot${x.entry.unsure || x.entry.dose.reported ? ' heard' : ''}${x.twin ? ' twin' : ''}${x.entry.out ? ' out' : ''}`}
                  style={{ left: `${at(yearOf(x.date))}%` }} title={`${doseDate(x.entry.dose, t)} · ${x.entry.dose.label} · ${where(x.entry.from)}`} />
              ))}
            </span>
          </li>
        ))}</ul>
      </div>
      <ul className="vz-keys">
        <li><i className="vz-dot" />{t('story.keySure')}</li>
        <li><i className="vz-dot heard" />{t('story.keyUnsure')}</li>
        {twins.size > 0 && <li><i className="vz-dot twin" />{t('story.keyTwin')}</li>}
      </ul></>}
      <details className="story-list">
        <summary><Icon name="down" size={16} />{t('story.list', { n: entries.length })}</summary>
        <ol>{[...dated, ...undated].map(e => {
          const twin = twins.get(e.id), p = productOf(e.dose.label)
          const flags = [
            twin && t('story.countedWith', { date: doseDate(twin.dose, t), from: where(twin.from) }),
            e.verified && t('entry.confirmed'),
            e.unsure && t('entry.uncertain'),
            e.dose.reported && t(e.dose.from === 'phone' ? 'entry.phone' : 'entry.reported'),
            e.out && t(e.dose.excluded ? 'entry.excluded' : 'entry.ignored'),
            p && !p.sold && t('story.old'),
          ].filter(Boolean)
          return (
            <li key={e.id} className={e.out ? 'out' : twin ? 'twin' : undefined}>
              <span className="num date">{doseDate(e.dose, t)}</span>
              <span className="vac"><b>{e.dose.label}</b>{e.dose.antigens.length > 0 && <small>{names(e)}</small>}</span>
              <span className="src">{where(e.from)}</span>
              {flags.length > 0 && <span className="flags">{flags.join(' · ')}</span>}
            </li>
          )
        })}</ol>
        {entries.some(e => productOf(e.dose.label)) && <p className="where">{t('story.source', { date: fmt(PRODUCT_SOURCE.date) })}</p>}
      </details>
    </section>
  )
}
