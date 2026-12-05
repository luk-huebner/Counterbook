import { DOCS, PASSAGES } from '../data/passages.ts'
import { CANTON, type Cite, type Conflict } from '../engine/index.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'

const PDF = /\.pdf$/i
/** "Impfplan 2026, Seite 23" */
export function useCiteName() {
  const { lang, t, canton } = useText()
  return (c: Cite) => ('canton' in c ? t('source.canton', { canton: canton(c.canton) }) : `${DOCS[PASSAGES[c.id].doc].short[lang]}, ${t('source.page', { n: PASSAGES[c.id].page })}`)
}
/** The same place in the same document is listed once, with every line that matters. */
export const uniqueCites = (list: Cite[]): Cite[] => list.filter((c, i) => list.findIndex(x => JSON.stringify(x) === JSON.stringify(c)) === i
  // the canton's line about one vaccine already shows its general conditions
  && !('canton' in c && !c.group && list.some(x => 'canton' in x && x.canton === c.canton && x.group)))

/** One official passage: verbatim, with the deciding words marked, and where to check it. Passages of the same page share one line. */
export function Source({ cite, inline, open }: { cite: Cite | Cite[]; inline?: boolean; open?: boolean }) {
  const name = useCiteName(), all = Array.isArray(cite) ? cite : [cite]
  return (
    <details className={inline ? 'src inline' : 'src'} open={open}>
      <summary>{!inline && <Icon name="down" size={16} />}{name(all[0])}</summary>
      {all.map((c, i) => <Body key={i} cite={c} />)}
    </details>
  )
}
export function Sources({ list, inline, open = 0 }: { list: Cite[]; inline?: boolean; open?: number }) {
  const name = useCiteName(), pages = new Map<string, Cite[]>()
  for (const c of uniqueCites(list)) pages.set(name(c), [...(pages.get(name(c)) ?? []), c])
  return <>{[...pages].map(([k, cites], i) => <Source key={k} cite={cites} inline={inline} open={i < open} />)}</>
}

function Body({ cite }: { cite: Cite }) {
  const { lang, t, canton, group } = useText()
  if ('canton' in cite) {
    const info = CANTON[cite.canton], rule = cite.group && info.rules[cite.group]
    return (
      <div className="quote">
        {rule && <p className="cell"><b>{group(cite.group!)}<Colon /></b> {t(`allowed.${rule.allowed}`)}{rule.minAge ? `, ${t('find.minAge', { n: rule.minAge })}` : ''}{rule.note ? <span lang="en">. {rule.note}</span> : null}</p>}
        {info.conditions && <p className="cell"><b>{t('source.conditions')}<Colon /></b> <span lang="en">{info.conditions}</span></p>}
        <p className="where">{DOCS.T01.title}, {DOCS.T01.publisher}, {DOCS.T01.version[lang]}{rule ? `, ${t('source.row', { n: rule.row })}` : ''}. {t('source.original')}: <a href={rule?.url || info.url} target="_blank" rel="noreferrer">{rule?.source || info.source}, {canton(cite.canton)}</a>, {rule?.date || info.date}</p>
      </div>
    )
  }
  const p = PASSAGES[cite.id], d = DOCS[p.doc], at = cite.line ? p.de.indexOf(cite.line) : -1
  const href = d.url && (PDF.test(d.url) ? `${d.url}#page=${p.page}` : d.url)
  return (
    <div className="quote">
      <blockquote lang="de">{at < 0 ? p.de : <>{p.de.slice(0, at)}<mark>{cite.line}</mark>{p.de.slice(at + cite.line!.length)}</>}</blockquote>
      {cite.line && at < 0 && <p className="decides"><b>{t('source.decidesPage')}<Colon /></b> <mark lang="de">{cite.line}</mark></p>}
      {lang !== 'de' && <p className="own">{p[lang].replace(/(\p{L})'(?=\p{L})/gu, '$1’')}<small>{t('source.unofficial')}</small></p>}
      <p className="where">{href ? <a href={href} target="_blank" rel="noreferrer">{d.title}</a> : d.title}, {d.publisher}, {d.version[lang]}, {t('source.page', { n: p.page })}</p>
    </div>
  )
}

export function Disagree({ list }: { list: Conflict[] }) {
  const { t, say } = useText()
  return <>{list.map((c, i) => (
    <div key={i} className="disagree"><p><Icon name="alert" size={18} /><span><b>{t('detail.conflict')}<Colon /></b> {say(c.text)}</span></p><Source cite={c.a} open /><Source cite={c.b} open /></div>
  ))}</>
}
