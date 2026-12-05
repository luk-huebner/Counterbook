/**
 * Charts of one person's vaccinations: where things stand, what is still to do and when, what was given and when, and per year.
 * The customer's page and the counter (after the customer's code) show the same charts. Every mark has its words beside it or a title;
 * the list under the charts is their table.
 */
import { fmt, parts, type Iso } from '../engine/dates.ts'
import type { UiKey } from '../i18n/index.ts'
import type { State, View } from './state.ts'
import { useText } from './text.tsx'
import { ahead, behind, groupOf, lanesFor, perYear, tally, type Lane, type Mark, type Shade } from './board.ts'

const NAME: Record<Shade, UiKey> = { ok: 'status.ok', later: 'status.later', info: 'chart.info', due: 'chart.due' }
const yearOf = (s: Iso) => { const [y, m, d] = parts(s); return y + (m - 1) / 12 + (d - 1) / 365 }
/** About how much of a phone-wide axis a word in a pill takes, in percent: "jetzt" less than "maintenant". */
export const room = (word: string) => Math.min(45, 8 + word.length * 3.2)

/** One whole, split by state: a tall bar with the count on each part; the legend names the parts and the vaccines in them. */
export function Overview({ lanes }: { lanes: Lane[] }) {
  const { t, short } = useText(), split = tally(lanes)
  if (!split.length) return null
  return (
    <div className="vz-overview">
      <div className="vz-bar" role="img" aria-label={split.map(p => `${t(NAME[p.shade])}: ${p.n}`).join(', ')}>
        {split.map(p => <span key={p.shade} className={`vz-part ${p.shade}`} style={{ flexGrow: p.n }} title={`${t(NAME[p.shade])}: ${p.n}`}><b>{p.n}</b></span>)}
      </div>
      <ul className="vz-legend">{split.map(p => (
        <li key={p.shade}><i className={`vz-key ${p.shade}`} /><b>{t(NAME[p.shade])}</b><span>{lanes.filter(l => l.shade === p.shade).map(l => short(l.group)).join(', ')}</span></li>
      ))}</ul>
    </div>
  )
}

/**
 * Year labels that do not run into each other or into the word at an end of the axis. Each label takes about 15% of the axis, centred on its year;
 * every year, or every second, fifth or tenth year when there are too many for the room.
 */
export function labels(ticks: number[], at: (y: number) => number, keep: [number, number]): number[] {
  const W = 15, PAD = 3, k = [1, 2, 5, 10].find(n => ticks.filter(y => y % n === 0).length * W <= 85) ?? 10
  const shown: number[] = [], taken: [number, number][] = [keep]
  for (const y of ticks.filter(y => y % k === 0)) {
    const a = at(y) - W / 2, b = at(y) + W / 2
    if (taken.every(([c, d]) => b + PAD <= c || a >= d + PAD)) { shown.push(y); taken.push([a, b]) }
  }
  return shown
}

/** What is still to do and when: one line per vaccine, from now to at most five years ahead. */
export function Upcoming({ lanes, today }: { lanes: Lane[]; today: Iso }) {
  const { t, short } = useText(), rows = ahead(lanes)
  if (!rows.length) return <p className="where">{t('chart.todoNone')}</p>
  const now = yearOf(today), far = Math.max(now + 1, ...rows.flatMap(l => (l.next ? [yearOf(l.next)] : [])))
  const end = Math.ceil(Math.min(now + 5, far)), at = (y: number) => Math.min(100, Math.max(0, ((y - now) / (end - now)) * 100))
  const ticks = Array.from({ length: end - Math.ceil(now) + 1 }, (_, i) => Math.ceil(now) + i), named = labels(ticks, at, [0, room(t('chart.now'))])
  const when = (l: Lane) => l.shade === 'due' ? t('chart.now') : l.shade === 'info' ? t('chart.info') : l.planned ? t('chart.visit', { date: fmt(l.next!) }) : t(l.shade === 'ok' ? 'list.nextFrom' : 'pay.from', { date: fmt(l.next!) })
  return (
    <div className="vz-chart vz-up">
      <div className="vz-axis" aria-hidden="true">
        <em style={{ left: 0 }}>{t('chart.now')}</em>
        {/* the last year ends at the edge instead of hanging over it */}
        {named.map(y => <span key={y} className={at(y) > 92 ? 'end' : undefined} style={{ left: `${at(y)}%` }}>{y}</span>)}
      </div>
      <ul>{rows.map(l => {
        const x = l.next && l.shade !== 'due' ? at(yearOf(l.next)) : 0, over = !!l.next && l.shade !== 'due' && yearOf(l.next) > end
        return (
          <li key={l.group} className={`vz-row ${l.shade}`}>
            <span className="vz-name"><b>{short(l.group)}</b><small className="num">{when(l)}</small></span>
            <span className="vz-track">
              {ticks.map(y => <i key={y} className="vz-grid" style={{ left: `${at(y)}%` }} />)}
              {x > 0 && <i className="vz-span" style={{ width: `${x}%` }} />}
              <i className={`vz-mark ${l.shade}`} style={{ left: `${x}%` }} title={`${short(l.group)}: ${when(l)}`} />
              {over && <em className="vz-over num">{l.next!.slice(0, 4)} →</em>}
            </span>
          </li>
        )
      })}</ul>
    </div>
  )
}

/** What was given and when: a dot per dose, at most ten years back; older doses are named at the left edge. */
export function History({ lanes, today }: { lanes: Lane[]; today: Iso }) {
  const { t, short } = useText(), rows = behind(lanes)
  if (!rows.length) return <p className="where">{t('chart.doneNone')}</p>
  const now = yearOf(today), first = Math.min(...rows.flatMap(l => l.past.map(yearOf)))
  const start = Math.floor(Math.max(now - 10, Math.min(now - 1, first))), at = (y: number) => Math.min(100, Math.max(0, ((y - start) / (now - start)) * 100))
  const ticks = Array.from({ length: Math.floor(now) - start + 1 }, (_, i) => start + i), named = labels(ticks, at, [100 - room(t('diary.today')), 100])
  return (
    <div className="vz-chart">
      <div className="vz-axis" aria-hidden="true">
        {named.map(y => <span key={y} style={{ left: `${at(y)}%` }}>{y}</span>)}
        <em className="end" style={{ left: '100%' }}>{t('diary.today')}</em>
      </div>
      <ul>{rows.map(l => {
        const last = l.past.at(-1)!, early = l.past.find(p => yearOf(p) < start)
        return (
          <li key={l.group} className={`vz-row ${l.shade}`}>
            <span className="vz-name"><b>{short(l.group)}</b><small className="num">{t('chart.last', { date: fmt(last) })}</small>{l.past.length > 1 && <small>{t('chart.doses', { n: l.past.length })}</small>}</span>
            <span className="vz-track">
              {ticks.map(y => <i key={y} className="vz-grid" style={{ left: `${at(y)}%` }} />)}
              {l.past.map(p => <i key={p} className={`vz-dot${l.heard?.includes(p) ? ' heard' : ''}`} style={{ left: `${at(yearOf(p))}%` }} title={`${short(l.group)}: ${fmt(p)}`} />)}
              {early && <em className="vz-early num">← {early.slice(0, 4)}</em>}
            </span>
          </li>
        )
      })}</ul>
    </div>
  )
}

/** Columns per year: given, due now, due later. A column is never wider than 24px; the total stands on top. */
export function PerYear({ lanes, today }: { lanes: Lane[]; today: Iso }) {
  const { t } = useText(), { years, before, after } = perYear(lanes, today), now = Number(today.slice(0, 4))
  const top = Math.max(1, ...years.map(y => y.given + y.due + y.later))
  if (years.every(y => !(y.given + y.due + y.later))) return before + after > 0 ? <p className="where">{t('chart.outside', { before, after })}</p> : null
  const said = (y: (typeof years)[number]) => [y.given && `${t('chart.given')} ${y.given}`, y.due && `${t('chart.dueNow')} ${y.due}`, y.later && `${t('chart.ahead')} ${y.later}`].filter(Boolean).join(', ')
  return (
    <div className="vz-years">
      <div className="vz-cols" role="img" aria-label={years.filter(y => y.given + y.due + y.later).map(y => `${y.year}: ${said(y)}`).join('; ')}>
        {years.map(y => {
          const n = y.given + y.due + y.later
          return (
            <div key={y.year} className={`vz-col${y.year === now ? ' this' : ''}`} title={n ? `${y.year}: ${said(y)}` : String(y.year)}>
              <span className="vz-plot">
                {n > 0 && <b className="num">{n}</b>}
                {n > 0 && <span className="vz-stack" style={{ height: `${Math.max(6, Math.round((n / top) * 92))}px` }}>
                  {y.later > 0 && <i className="later" style={{ flexGrow: y.later }} />}
                  {y.due > 0 && <i className="due" style={{ flexGrow: y.due }} />}
                  {y.given > 0 && <i className="given" style={{ flexGrow: y.given }} />}
                </span>}
              </span>
              <small className="num">{y.year}</small>
            </div>
          )
        })}
      </div>
      <ul className="vz-keys">
        <li><i className="vz-key ok" />{t('chart.given')}</li>
        <li><i className="vz-key due" />{t('chart.dueNow')}</li>
        <li><i className="vz-key later" />{t('chart.ahead')}</li>
      </ul>
      {(before > 0 || after > 0) && <p className="where">{t('chart.outside', { before, after })}</p>}
    </div>
  )
}

/** The three time charts: as cards of their own on the customer's page, side by side inside one card where the counter has the room. */
export function Charts({ lanes, extra, today, heard, cards }: { lanes: Lane[]; extra: Lane[]; today: Iso; heard?: boolean; cards?: boolean }) {
  const { t } = useText(), all = [...lanes, ...extra], Head = cards ? 'h2' : 'h3', cls = cards ? 'card vz-card' : 'vz-card'
  const body = <>
    <section className={cls}><Head>{t('chart.todo')}</Head><Upcoming lanes={lanes} today={today} /></section>
    <section className={cls}><Head>{t('chart.done')}</Head><History lanes={all} today={today} />{heard && <p className="where">{t('chart.heard')}</p>}</section>
    {all.some(l => l.past.length || l.next || l.shade === 'due') && <section className={cls}><Head>{t('chart.years')}</Head><PerYear lanes={all} today={today} />{all.some(l => l.next) && <p className="where">{t('chart.yearsHint')}</p>}</section>}
  </>
  return cards ? body : <div className="vz-all">{body}</div>
}

/** At the counter after the customer's code: the counter's own verdicts, with the doses the phone brought drawn hollow until they are confirmed. */
export function CounterBoard({ s, v }: { s: State; v: View }) {
  const { t } = useText()
  if (!v.result) return null
  const marks: Mark[] = v.rows.flatMap(r => { const d = r.dose, g = groupOf(d.antigens); return g && !d.excluded && d.dates.length ? [{ group: g, date: d.dates[0], heard: !!d.reported }] : [] })
  const all = lanesFor(v.result, marks, [], s.visit), lanes = all.filter(l => l.shade !== 'none'), extra = all.filter(l => l.shade === 'none')
  const done = lanes.filter(l => l.shade === 'ok' || l.shade === 'later').length
  return (
    <section className="card board-card">
      <header><h2>{t('board.title')}</h2><p className="where">{lanes.length ? t('diary.ring', { done, n: lanes.length }) : t('diary.ringNone')}</p></header>
      <Overview lanes={lanes} />
      <Charts lanes={lanes} extra={extra} today={s.visit} heard={marks.some(m => m.heard)} />
    </section>
  )
}
