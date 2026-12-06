import { useEffect, useId, useState } from 'react'
import { fmt } from '../engine/dates.ts'
import { CANTONS, type Canton } from '../engine/index.ts'
import { typedBirth, type Action, type State, type View } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Crop } from './Photo.tsx'
import { Icon } from './icons.tsx'

export function CantonSelect({ value, onChange, empty, id, label }: { value?: Canton; onChange: (c: Canton | undefined) => void; empty?: string; id?: string; label?: string }) {
  const { canton } = useText()
  const list = [...CANTONS].sort((a, b) => canton(a).localeCompare(canton(b)))
  return (
    <select id={id} aria-label={label} value={value ?? ''} onChange={e => onChange((e.target.value || undefined) as Canton | undefined)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {list.map(c => <option key={c} value={c}>{canton(c)}</option>)}
    </select>
  )
}

export function BirthInput({ value, approx, visit, onChange, id }: { value?: string; approx: boolean; visit: string; onChange: (b: string, approx: boolean) => void; id?: string }) {
  const { t } = useText()
  const shown = value && !approx ? fmt(value) : ''
  const [text, setText] = useState(shown), [bad, setBad] = useState(false)
  useEffect(() => { setText(shown); setBad(false) }, [shown])
  const take = () => {
    if (!text.trim()) { setText(shown); return }
    const b = typedBirth(text, visit)
    setBad(!b)
    if (b && (b.birth !== value || b.approx !== approx)) onChange(b.birth, b.approx)
  }
  return <input id={id} className="num" inputMode="text" autoComplete="off" value={text} placeholder={approx ? t('person.approx') : t('start.ageHint')} aria-invalid={bad || undefined} onChange={e => setText(e.target.value)} onBlur={take} onKeyDown={e => e.key === 'Enter' && (e.currentTarget.blur(), e.preventDefault())} />
}

export function PersonCard({ s, v, dispatch }: { s: State; v: View; dispatch: (a: Action) => void }) {
  const { t, canton } = useText(), id = useId(), [edit, setEdit] = useState(false)
  const set = (value: State['person']) => dispatch({ do: 'person', value })
  const p = v.reading?.person, photoOf = (page?: number) => (page === undefined ? undefined : s.photos.filter(x => x.raw)[page])
  const b = p?.boxes.birth, home = p?.boxes.address2 ?? p?.boxes.address, fields = edit || !v.birth
  // names read from a single line, or from a photo with two people: compared once, then they count as typed
  const names = p?.nameLevel === 'check' && s.person.name === undefined && s.person.firstName === undefined ? [p.boxes.firstName, p.boxes.name].filter(x => !!x) : []
  const line = [v.age !== undefined && t('person.years', { n: v.age }), v.birth && !v.approx && fmt(v.birth), v.sex && t(`person.${v.sex}`), v.residence && `${t('person.home')} ${canton(v.residence)}`].filter(Boolean).join(' · ')
  return (
    <section className="card person">
      <h2 className="sr">{t('person')}</h2>
      <div className="who">
        <input className="name" aria-label={t('person.first')} placeholder={t('person.first')} value={v.firstName} onChange={e => set({ firstName: e.target.value })} autoComplete="off" />
        <input className="name" aria-label={t('person.name')} placeholder={t('person.name')} value={v.name} onChange={e => set({ name: e.target.value })} autoComplete="off" />
      </div>
      {v.birth && <p className="line num">{line}{' '}<button type="button" className="link" aria-expanded={fields} onClick={() => setEdit(!edit)}>{t('person.edit')}</button></p>}
      {fields && <dl className="fields">
        <div className={v.birth ? '' : 'need'}>
          <dt><label htmlFor={`${id}b`}>{v.birth ? t('person.birth') : t('start.age')}</label></dt>
          <dd><BirthInput id={`${id}b`} value={v.birth} approx={v.approx} visit={s.visit} onChange={(birth, approx) => set({ birth, approx })} />{v.age !== undefined && <span className="age">{t('person.years', { n: v.age })}</span>}</dd>
        </div>
        <div>
          <dt>{t('person.sex')}</dt>
          <dd><span className="seg" role="group" aria-label={t('person.sex')}>{(['f', 'm'] as const).map(x => <button key={x} type="button" aria-pressed={v.sex === x} onClick={() => set({ sex: x })}>{t(`person.${x}`)}</button>)}</span></dd>
        </div>
        <div>
          <dt><label htmlFor={`${id}c`}>{t('person.home')}</label></dt>
          <dd><CantonSelect id={`${id}c`} value={v.residence} empty={t('person.unknown')} onChange={residence => residence && set({ residence })} />{p?.place && !s.person.residence && <small>{p.place}</small>}</dd>
        </div>
      </dl>}
      {p?.other && <p className="written"><Icon name="alert" size={18} /><span><b>{t('person.two')}</b>{p.other.birth && <> ({t('person.birth')} {fmt(p.other.birth)})</>}</span></p>}
      {names.length > 0 && (
        <div className="ask-birth">
          <p><b>{t('person.first')}, {t('person.name')}<Colon /></b> {t('person.check')}</p>
          {names.map((x, i) => <Crop key={i} photo={photoOf(x.page)} box={x.box} pad={0.4} />)}
          <div className="chips"><button type="button" className="chip" onClick={() => set({ firstName: v.firstName, name: v.name })}>{t('entry.ok')}</button></div>
        </div>
      )}
      {p && !v.birthSure && (
        <div className="ask-birth">
          <p><b>{t('person.birth')}<Colon /></b> {t('person.check')}</p>
          {b && <Crop photo={photoOf(b.page)} box={b.box} pad={0.5} />}
          <div className="chips">{v.birthOptions.map(x => <button key={x} type="button" className="chip num" onClick={() => set({ birth: x, approx: false })}>{fmt(x)}</button>)}</div>
        </div>
      )}
      {p && !v.residenceSure && home && (
        <div className="ask-birth">
          <p><b>{t('person.home')}<Colon /></b> {t('person.check')}</p>
          <Crop photo={photoOf(home.page)} box={home.box} pad={0.4} />
          <div className="chips">
            {p.residence && <button type="button" className="chip" onClick={() => set({ residence: p.residence })}>{canton(p.residence)}</button>}
            <CantonSelect empty={t('person.unknown')} label={t('person.home')} onChange={residence => residence && set({ residence })} />
          </div>
        </div>
      )}
      {(p?.allergies || p?.remarks) && <p className="written"><Icon name="alert" size={18} /><span><b>{t('person.written')}<Colon /></b> {[p.allergies && t('person.allergies', { x: p.allergies }), p.remarks].filter(Boolean).join(' · ')}</span></p>}
    </section>
  )
}
