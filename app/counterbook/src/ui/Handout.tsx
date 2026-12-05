import { accessKey } from './net.ts'
import { useEffect, useRef, useState } from 'react'
import QR from 'qrcode'
import { fmt } from '../engine/dates.ts'
import { LANGS, REFORM, type GroupId, type Lang, type Plan } from '../engine/index.ts'
import type { PassageId } from '../data/passages.ts'
import type { UiKey } from '../i18n/index.ts'
import { TODAY, type State, type View } from './state.ts'
import { Colon, LangContext, textFor, useText } from './text.tsx'
import { Icon, Mark } from './icons.tsx'
import { Sources } from './Source.tsx'
import { calendar, lastHand, makeHand, pack, rememberHand, unpack, type Hand, type HandItem } from './hand.ts'
import { checkedOn } from './approve.ts'
import { fromPharmacy, loadDiary, merge, saveDiary } from './diary.ts'

const LANG_NAMES: Record<Lang, string> = { de: 'Deutsch', fr: 'Français', en: 'English' }

/** The pharmacist hands the result over: a code on the screen or a printed page. */
export function HandDialog({ s, v, plan, lan, access, onClose }: { s: State; v: View; plan?: Plan; lan: string[]; access: string; onClose: () => void }) {
  const { t } = useText(), ref = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const [lang, setLang] = useState<Lang>(s.lang), [link, setLink] = useState('')
  const checked = checkedOn(s, v)
  useEffect(() => { ref.current?.showModal() }, [])
  useEffect(() => {
    let off = false
    void pack(makeHand(v.result!.groups, plan, s.skip, lang, s.pharmacy, s.visit, s.given, checked)).then(code => {
      if (off) return
      // a phone cannot open "localhost", so the code carries the address of this machine in the local network
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname), base = local && lan[0] ? `http://${lan[0]}:${location.port}` : location.origin
      // opened through a tunnel or from another device, the phone needs the same key as this screen, or it only sees "Private demo."
      const k = access || accessKey(), path = `${location.pathname}#/p/${code}`, key = !local && k ? `?k=${encodeURIComponent(k)}` : ''
      setLink(path)
      if (canvas.current) void QR.toCanvas(canvas.current, `${base}${location.pathname}${key}#/p/${code}`, { errorCorrectionLevel: 'L', margin: 2, width: 360, color: { dark: '#141414', light: '#ffffff' } })
    })
    return () => { off = true }
  }, [lang, v.result, plan, s.skip, s.pharmacy, s.visit, s.given, checked, lan, access])
  return (
    <dialog ref={ref} className="hand-dialog" onClose={onClose} onClick={e => e.target === ref.current && ref.current?.close()}>
      <button type="button" className="close" onClick={() => ref.current?.close()} aria-label={t('close')}><Icon name="cross" /></button>
      <h2>{t('hand.button')}</h2>
      <div className="seg" role="group" aria-label={t('hand.lang')}>{LANGS.map(l => <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_NAMES[l]}</button>)}</div>
      <canvas ref={canvas} width={360} height={360} />
      <p>{t('hand.hint')}</p>
      {!checked && <p className="prelim"><Icon name="alert" size={18} /><span>{t('gate.prelim')}</span></p>}
      <a className="button primary" href={link || undefined} target="_blank" rel="noreferrer">{t('hand.open')}<Icon name="out" size={18} /></a>
    </dialog>
  )
}

// ---- what the person sees on their own phone -----------------------------------------------------------
export function HandPage({ code }: { code: string }) {
  const [h, setH] = useState<Hand | null | undefined>(), [lang, setLang] = useState<Lang>('de')
  useEffect(() => { void unpack(code).then(x => { setH(x ?? null); if (x) setLang(lastHand()?.code === code ? lastHand()!.lang : x.lang) }) }, [code])
  useEffect(() => { if (h) rememberHand(code, lang) }, [h, code, lang])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  if (h === undefined) return null
  const { t } = textFor(lang)
  return <LangContext.Provider value={lang}>{h ? <Page h={h} lang={lang} setLang={setLang} /> : <main className="paper"><p>{t('hand.bad')}</p></main>}</LangContext.Provider>
}

function Page({ h, lang, setLang }: { h: Hand; lang: Lang; setLang: (l: Lang) => void }) {
  const x = useText(), { t, canton } = x
  useEffect(() => { document.title = t('hand.title') }, [t])
  const part = (b: HandItem['bucket']) => h.items.filter(i => i.bucket === b)
  const save = () => {
    const ics = calendar(h, g => `${t('col.vaccine')}: ${[...new Set(g)].map(x.group).join(', ')}`, t('hand.bring'))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'impfungen.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const given = h.given ?? [], coming = [...part('due'), ...part('later')], wanted = coming.filter(i => i.verdict !== 'doctor' && !given.includes(i.group)).map(i => i.group), now = part('due').filter(i => !given.includes(i.group))
  // the person keeps it on this phone: what was given today and the next dates, nothing else
  const keep = () => {
    if (!confirm(t('diary.saveAsk'))) return
    saveDiary(merge(loadDiary(), { canton: h.canton, doses: fromPharmacy(given, h.visit, h.visits), visits: h.visits.filter(v => v.date > h.visit) }, TODAY))
    location.hash = '#/me'
  }
  const times = (g: GroupId) => h.visits.filter(v => v.groups.includes(g)).length
  const month = new Intl.DateTimeFormat(`${lang}-CH`, { month: 'short', year: 'numeric' })
  return (
    <main className="paper">
      <div className="paper-top"><h1 className="brand"><Mark size={32} />{t('hand.title')}</h1><div className="seg" role="group">{LANGS.map(l => <button key={l} type="button" aria-pressed={lang === l} aria-label={LANG_NAMES[l]} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}</div></div>
      <section className={now.length ? 'hero' : 'hero calm'}>
        {given.length > 0 && <p className="given-today"><Icon name="check" size={20} /><span><b>{t('hand.given')}<Colon /></b> {given.map(g => x.group(g)).join(', ')}</span></p>}
        {now.length > 0 ? <p className="big"><b className="num">{now.length}</b><span>{t('hand.count', { n: now.length })}</span></p> : <h2 className="calm-title">{t('hand.calm')}</h2>}
        {now.length > 0 && <p className="names">{now.map(i => x.group(i.group)).join(', ')}</p>}
        <p className="from">{t('hand.from', { date: fmt(h.visit), canton: canton(h.canton) })}</p>
        <p className={h.checked ? 'checked' : 'checked prelim'}>{h.checked ? <><Icon name="check" size={18} />{t('hand.checked', { date: fmt(h.checked) })}</> : t('hand.prelim')}</p>
        <a className="button go" href={`#/map${wanted.length ? `?v=${wanted[0]}` : ''}`}><Icon name="pin" size={20} />{t('hand.map')}</a>
      </section>
      {h.visits.length > 0 && (
        <section className="dates">
          <h2>{t('hand.visits')}</h2>
          <ol>{h.visits.map((v, n) => (
            <li key={n}>
              {v.date <= h.visit ? <span className="cal today">{t('plan.today')}</span> : <span className="cal num"><b>{Number(v.date.slice(8, 10))}</b>{month.format(new Date(`${v.date}T12:00:00`))}</span>}
              <span>{v.date > h.visit && <small>{t('hand.fromDate', { date: fmt(v.date) })}</small>}{v.groups.map(g => x.group(g) + (times(g) > 1 ? ` (${t('hand.of', { i: h.visits.slice(0, n + 1).filter(o => o.groups.includes(g)).length, n: times(g) })})` : '')).join(', ')}</span>
            </li>
          ))}</ol>
          {h.visits.some(v => v.date > h.visit) && <button type="button" onClick={save}><Icon name="calendar" size={18} />{t('hand.calendar')}</button>}
        </section>
      )}
      {part('due').length > 0 && <section><h2>{t('hand.due')}</h2>{part('due').map(i => <Item key={i.group} i={i} h={h} />)}</section>}
      {part('later').length > 0 && <section><h2>{t('hand.later')}</h2>{part('later').map(i => <Item key={i.group} i={i} h={h} />)}</section>}
      {part('info').length > 0 && <section><h2>{t('hand.open2')}</h2><ul className="plain">{part('info').map(i => <li key={i.group}><b>{x.group(i.group)}</b>{x.say(i.headline!)}</li>)}</ul></section>}
      {part('ok').length > 0 && <section><h2>{t('hand.ok')}</h2><ul className="plain">{part('ok').map(i => <li key={i.group}><b>{x.group(i.group)}</b>{x.say(i.headline!)}</li>)}</ul></section>}
      {coming.length > 0 && <Terms items={coming} h={h} />}
      {coming.length > 0 && (
        <section className="after">
          <h2>{t('hand.after')}</h2>
          <p>{t('hand.afterText')}</p><p>{t('hand.afterMore')}</p>
          <From list={['reactions']} />
        </section>
      )}
      <div className="paper-do">
        <button type="button" className="primary" onClick={keep}><Icon name="calendar" size={18} />{t('hand.save')}</button>
        <button type="button" onClick={() => print()}><Icon name="print" size={18} />{t('hand.print')}</button>
      </div>
      <p>{t('hand.bring')}</p>
      <p className="where">{t('hand.decides')}</p>
    </main>
  )
}

const payText = (i: HandItem, date: string): UiKey => {
  const p = date < REFORM ? i.now : i.later
  return p === 'order' && i.later === 'covered' ? 'hand.payNow' : p === 'covered' ? 'hand.payCovered' : p === 'order' ? 'hand.payOrder' : p === 'check' ? 'hand.payCheck' : 'hand.payNever'
}
/** Where the plan says how long a vaccination lasts. */
const LASTS: Record<GroupId, PassageId> = { flu: 'fluTime', covid: 'covid65', rsv: 'rsvOnce', zoster: 'zosterDoses', pneumo: 'pneumoWho', dtp: 'dtpIntervals', tbe: 'tbeBooster', mening: 'menRiskBooster' }

const start = (i: HandItem, h: Hand) => h.visits.find(v => v.groups.includes(i.group))?.date ?? (i.date && i.date > h.visit ? i.date : h.visit)

function Item({ i, h }: { i: HandItem; h: Hand }) {
  const { t, say, group } = useText()
  // in pregnancy these two are given for the child
  const baby = i.cites[0] === 'rsvPregnant' ? 'rsvBaby' : i.cites[0] === 'pertussisPregnant' ? 'dtpBaby' : undefined
  const planned = h.visits.some(v => v.groups.includes(i.group)), from = start(i, h)
  return (
    <article className="hand-item">
      <h3>{group(i.group)}</h3>
      <p>{t(baby === 'rsvBaby' ? 'about.rsvBaby' : `about.${i.group}`)}</p>
      <dl>
        {i.why && <div><dt>{t('hand.why')}</dt><dd>{say(i.why)}</dd></div>}
        {i.doses > 0 && <div><dt>{t('hand.howMany')}</dt><dd>{i.doses > 1 ? t('hand.dose', { n: i.doses }) : t('hand.dose1')}</dd></div>}
        {!planned && <div><dt>{t('hand.when')}</dt><dd>{from <= h.visit ? t('hand.today') : t('hand.fromDate', { date: fmt(from) })}</dd></div>}
        <div><dt>{t('hand.protect')}</dt><dd>{t(`protect.${baby ?? i.group}`)}</dd></div>
      </dl>
      <From list={[...i.cites, baby === 'rsvBaby' ? 'rsvBaby' : baby ? 'pertussisPayPregnant' : LASTS[i.group]]} />
    </article>
  )
}

/** Place and payment are the same for most vaccinations, so each answer appears once with the names it covers. */
function Terms({ items, h }: { items: HandItem[]; h: Hand }) {
  const { t, group, canton } = useText()
  const rows = (ask: UiKey, answer: (i: HandItem) => string) => {
    const by = new Map<string, GroupId[]>()
    for (const i of items) by.set(answer(i), [...(by.get(answer(i)) ?? []), i.group])
    return [...by].map(([text, groups], n) => <div key={text}><dt>{n === 0 && t(ask)}</dt><dd>{by.size > 1 && <b>{groups.map(group).join(', ')}<Colon /> </b>}{text}</dd></div>)
  }
  const pays = items.map(i => payText(i, start(i, h)))
  const from: PassageId[] = ['cantonsDecide', ...(pays.includes('hand.payNow') ? ['reform' as const] : []), ...(pays.some(p => p !== 'hand.payNever') ? ['franchise' as const] : []), ...(pays.includes('hand.payNever') && items.some(i => i.group === 'rsv') ? ['rsvPay' as const] : [])]
  return (
    <section>
      <h2>{t('hand.terms')}</h2>
      <div className="hand-item"><dl>
        {rows('hand.where', i => t(i.verdict === 'doctor' ? 'hand.whereDoctor' : i.verdict === 'order' ? 'hand.whereOrder' : 'hand.wherePharmacy', { canton: canton(h.canton) }))}
        {rows('hand.cost', i => t(payText(i, start(i, h))))}
      </dl><From list={from} /></div>
    </section>
  )
}
function From({ list }: { list: PassageId[] }) {
  const { t } = useText()
  return <div className="hand-src"><span>{t('hand.sources')}<Colon /></span><Sources inline list={list.map(id => ({ id }))} /></div>
}
