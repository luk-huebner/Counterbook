import { DOCS, PASSAGES, type PassageId } from '../data/passages.ts'
import type { Cite, GroupId } from '../engine/index.ts'
import { useText } from './text.tsx'
import { useCiteName } from './Source.tsx'

type Topic = 'schema' | 'schemaImmuno' | 'schemaACWY' | 'schemaB' | 'fast' | 'catchup' | 'timing' | 'booster' | 'together' | 'before' | 'earlier' | 'product' | 'area'

/**
 * What the official documents say about each vaccine itself: schedule, timing, boosters, what to watch.
 * Verbatim and with the page, the same for every person; what applies to this person is in the lines above.
 */
export const INFO: Record<GroupId, [Topic, PassageId][]> = {
  flu: [['timing', 'fluTime'], ['product', 'fluHigh']],
  covid: [['schema', 'covidGap'], ['timing', 'covid65']],
  rsv: [['schema', 'rsvOnce'], ['timing', 'rsvTime'], ['together', 'rsvTogether'], ['product', 'rsvNeutral']],
  zoster: [['schema', 'zosterDoses'], ['schemaImmuno', 'zosterFast'], ['before', 'zosterActive'], ['before', 'zosterBefore'], ['earlier', 'zosterLive']],
  pneumo: [['schema', 'pneumo65'], ['earlier', 'pneumoAfter13'], ['earlier', 'pneumoAfter15'], ['earlier', 'pneumoAfter23']],
  dtp: [['booster', 'dtpIntervals'], ['booster', 'dtp26'], ['catchup', 'dtpSeries'], ['catchup', 'noRestart'], ['earlier', 'dtpTetanusCounts']],
  tbe: [['schema', 'tbeSchedule'], ['fast', 'tbeFast'], ['booster', 'tbeBooster'], ['area', 'tbeArea']],
  mening: [['schemaACWY', 'menA2'], ['schemaB', 'menB2'], ['booster', 'menRiskBooster']],
}

const PDF = /\.pdf$/i

/** One official sentence in the language of the page, with the page it is on; outside German our own translation, the German text is one tap away. */
export function QuoteShort({ id }: { id: PassageId }) {
  const { lang } = useText(), p = PASSAGES[id]
  return <><q lang={lang}>{lang === 'de' ? p.de : p[lang].replace(/(\p{L})'(?=\p{L})/gu, '$1’')}</q><CiteLink id={id} /></>
}
/** The document and page of a sentence, opening the page where the document is online. */
export function CiteLink({ id }: { id: PassageId }) {
  const name = useCiteName(), p = PASSAGES[id], d = DOCS[p.doc], href = d.url && (PDF.test(d.url) ? `${d.url}#page=${p.page}` : d.url)
  return href ? <a className="at" href={href} target="_blank" rel="noreferrer">{name({ id })}</a> : <span className="at">{name({ id })}</span>
}

/** One official sentence: verbatim in German, our translation beside it, and the page it is on. */
export function Quote({ id }: { id: PassageId }) {
  const { t, lang } = useText(), name = useCiteName()
  const p = PASSAGES[id], d = DOCS[p.doc], href = d.url && (PDF.test(d.url) ? `${d.url}#page=${p.page}` : d.url)
  return <>
    <q lang="de">{p.de}</q>
    {lang !== 'de' && <span className="own">{p[lang].replace(/(\p{L})'(?=\p{L})/gu, '$1’')} <small>{t('source.unofficial')}</small></span>}
    {href ? <a className="at" href={href} target="_blank" rel="noreferrer">{name({ id })}</a> : <span className="at">{name({ id })}</span>}
  </>
}

/** Passages already shown in this panel are left out. */
export function About({ group, shown }: { group: GroupId; shown: Cite[] }) {
  const { t } = useText()
  const seen = new Set(shown.flatMap(c => ('id' in c ? [c.id] : [])))
  const list = INFO[group].filter(([, id]) => !seen.has(id))
  if (!list.length) return null
  const topics = [...new Set(list.map(([topic]) => topic))]
  return (
    <section className="about">
      <h4>{t('detail.about')}</h4>
      <dl>
        {topics.map(topic => (
          <div key={topic}>
            <dt>{t(`about.${topic}`)}</dt>
            {list.filter(([x]) => x === topic).map(([, id]) => <dd key={id}><Quote id={id} /></dd>)}
          </div>
        ))}
      </dl>
    </section>
  )
}
