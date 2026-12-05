import { useMemo, useState } from 'react'
import { fmt } from '../engine/dates.ts'
import { analyse, GROUPS, type GroupId } from '../engine/index.ts'
import type { MsgKey } from '../i18n/engine.ts'
import { TODAY } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { Tag, bucketOf } from './Results.tsx'
import { personFor } from './intake.ts'
import { countdown, deleteDiary, doseOf, loadDiary, merge, saveDiary, type Diary } from './diary.ts'
import { ics } from './hand.ts'
import { checkedProfile, forgetCheck } from './Check.tsx'

/** The customer's own page: last dose, next date, what is recommended. Everything is worked out on this phone. */
/** The check just finished in this tab, shown before the person decides to keep it on the phone. */
const fromCheck = (): Diary | undefined => { const p = checkedProfile(); return p && { v: 1, ...p, doses: [], visits: [], since: TODAY } }

export function DiaryPage() {
  const { t, say, group, short, canton } = useText(), [saved, setSaved] = useState(loadDiary), [draft, setDraft] = useState(() => (loadDiary() ? undefined : fromCheck()))
  const d = saved ?? draft
  const r = useMemo(() => (d?.age !== undefined && d.canton ? analyse(personFor({ age: d.age, sex: d.sex, canton: d.canton, facts: d.facts ?? {} }, TODAY, d.doses.map(doseOf))) : undefined), [d])
  // nothing is written to the phone before the person agrees
  const put = (x: Diary) => { if (!saved && !confirm(t('diary.saveAsk'))) return; saveDiary(x); setSaved(x); setDraft(undefined) }
  if (!d) return (
    <main className="paper diary">
      <section className="hero calm"><h2 className="calm-title">{t('hand.title')}</h2><p className="names">{t('diary.empty')}</p><a className="button go" href="#/check"><Icon name="check" />{t('home.meStart')}</a></section>
      <p className="where">{t('diary.where')}</p>
    </main>
  )
  const visit = d.visits.filter(v => v.date >= TODAY).sort((a, b) => (a.date < b.date ? -1 : 1))[0]
  const of = (b: string) => (r?.groups ?? []).filter(g => bucketOf(g.due, TODAY) === b)
  const now = of('due'), later = of('later').sort((a, b) => (a.due.from! < b.due.from! ? -1 : 1))
  const last = (g: GroupId) => d.doses.filter(x => x.group === g).at(-1)
  const days = visit ? Math.round((Date.parse(visit.date) - Date.parse(TODAY)) / 864e5) : 0
  // reminders for the planned visits and for every date the rules give from now on
  const remind = () => {
    const title = (g: GroupId[]) => `${t('col.vaccine')}: ${[...new Set(g)].map(group).join(', ')}`
    const list = [...d.visits.filter(v => v.date > TODAY).map(v => ({ date: v.date, title: title(v.groups), note: t('hand.bring') })),
      ...later.filter(g => !d.visits.some(v => v.date > TODAY && v.groups.includes(g.group))).map(g => ({ date: g.due.from!, title: title([g.group]), note: t('diary.info') }))]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([ics(list, TODAY)], { type: 'text/calendar' })); a.download = 'impfungen.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const canRemind = d.visits.some(v => v.date > TODAY) || later.length > 0
  return (
    <main className="paper diary">
      {visit ? (
        <section className="hero">
          <h2>{t('diary.next')}</h2>
          {days > 0 ? <p className="big"><b className="num">{days}</b><span>{t('diary.days', { n: days })}</span></p> : <p className="big"><span>{t('plan.today')}</span></p>}
          <p className="names">{visit.groups.map(g => group(g)).join(', ')}</p>
          <p className="from num">{fmt(visit.date)}</p>
          {canRemind && <><button type="button" className="go" onClick={remind}><Icon name="calendar" />{t('diary.remind')}</button><p className="from">{t('diary.remindHint')}</p></>}
        </section>
      ) : now.length > 0 ? (
        <section className="hero">
          <h2>{t('diary.dueNow')}</h2>
          <p className="big"><b className="num">{now.length}</b><span>{t('hero.count', { n: now.length })}</span></p>
          <p className="names">{now.map(g => short(g.group)).join(', ')}</p>
          <a className="button go" href={`#/map?v=${now[0].group}&c=1`}><Icon name="pin" />{t('hand.map')}</a>
        </section>
      ) : (
        <section className="hero calm">
          <h2>{t('diary.nextDue')}</h2>
          <p className="calm-title">{later[0] ? `${short(later[0].group)}, ${t('pay.from', { date: fmt(later[0].due.from!) })}` : r ? t('hero.allSet') : t('diary.noHealth')}</p>
          {later[0] && <p className="names">{(c => t(c.key, { n: c.n }))(countdown(TODAY, later[0].due.from!))}</p>}
          {canRemind && <><button type="button" className="go" onClick={remind}><Icon name="calendar" />{t('diary.remind')}</button><p className="from">{t('diary.remindHint')}</p></>}
        </section>
      )}

      {!saved && (
        <section className="draft">
          <p><Icon name="alert" size={18} /><span>{t('diary.draft')}</span></p>
          <button type="button" className="primary" onClick={() => put(d)}><Icon name="phone" size={18} />{t('check.save')}</button>
        </section>
      )}

      <section className="card diary-list">
        <header><h2>{t('diary.list')}</h2></header>
        <ul>{GROUPS.map(g => {
          const x = r?.groups.find(y => y.group === g), l = last(g), b = x && bucketOf(x.due, TODAY), next = x?.due.from && x.due.from > TODAY ? countdown(TODAY, x.due.from) : undefined
          return (
            <li key={g}>
              <div className="fit-top"><b>{group(g)}</b>{x && <Tag d={x.due} visit={TODAY} />}</div>
              <p className="sub">
                <span>{t('diary.last')}<Colon /> {l ? `${fmt(l.date)}, ${t(l.by === 'pharmacy' ? 'diary.fromPharmacy' : 'diary.mine')}` : t('diary.never')}</span>
                {x && (b === 'ok' || b === 'later') && next && <span className="num">{t('list.nextFrom', { date: fmt(x.due.from!) })} · {t(next.key, { n: next.n })}</span>}
              </p>
            </li>
          )
        })}</ul>
        <p className="law">{t('diary.info')}</p>
      </section>

      <AddDose d={d} onSave={put} />

      <section className="card">
        <header><h2>{t('diary.health')}</h2></header>
        {d.age !== undefined ? <>
          <p>{[t('person.years', { n: d.age }), d.sex && t(`person.${d.sex}`), d.canton && `${t('person.home')} ${canton(d.canton)}`].filter(Boolean).join(' · ')}</p>
          <p className="where">{Object.entries(d.facts ?? {}).filter(([id, v]) => v && v !== 'no' && !['ticks', 'allergy', 'chickenpox'].includes(id)).map(([id, v]) => say({ k: (v === 'unknown' || v === 'yes' ? `fact.${id}` : `fact.${id}.${v}`) as MsgKey })).join(' · ') || t('diary.healthy')}</p>
          <p className="where">{t('diary.healthHint')}</p>
        </> : <p className="where">{t('diary.noHealth')}</p>}
        <a className="button" href="#/check">{t('diary.recheck')}</a>
      </section>

      {saved && <p className="where">{t('diary.where')}</p>}
      <button type="button" className="delete" onClick={() => { if (confirm(t('diary.deleteAsk'))) { deleteDiary(); forgetCheck(); setSaved(undefined); setDraft(undefined) } }}><Icon name="trash" size={18} />{t('diary.delete')}</button>
    </main>
  )
}

function AddDose({ d, onSave }: { d: Diary; onSave: (d: Diary) => void }) {
  const { t, group } = useText(), [g, setG] = useState<GroupId>('flu'), [date, setDate] = useState('')
  const ok = /^\d{4}-\d\d-\d\d$/.test(date) && date <= TODAY && date >= '1940-01-01'
  return (
    <section className="card add-dose">
      <header><h2>{t('diary.add')}</h2></header>
      <form onSubmit={e => { e.preventDefault(); if (ok) { onSave(merge(d, { doses: [{ group: g, date, by: 'me' }] }, TODAY)); setDate('') } }}>
        <label><span>{t('col.vaccine')}</span><select value={g} onChange={e => setG(e.target.value as GroupId)}>{GROUPS.map(x => <option key={x} value={x}>{group(x)}</option>)}</select></label>
        <label><span>{t('diary.date')}</span><input type="date" className="num" value={date} max={TODAY} min="1940-01-01" onChange={e => setDate(e.target.value)} /></label>
        <button type="submit" className="primary" disabled={!ok}><Icon name="plus" size={18} />{t('diary.add')}</button>
      </form>
      {d.doses.some(x => x.by === 'me') && (
        <ul className="mine">{d.doses.map((x, i) => x.by === 'me' && (
          <li key={i}><span>{group(x.group)}, <span className="num">{fmt(x.date)}</span></span><button type="button" className="link" onClick={() => onSave({ ...d, doses: d.doses.filter((_, j) => j !== i) })}>{t('diary.remove')}</button></li>
        ))}</ul>
      )}
    </section>
  )
}
