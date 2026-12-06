import type { Plan } from '../engine/index.ts'
import type { Action, State, View } from './state.ts'
import { useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { checkedOn, gateOf, ready, signatureOf } from './approve.ts'

/** Before the sheet goes to the person. The pharmacist decides; the app only lists what is still open. */
export function Approve({ s, v, plan, dispatch }: { s: State; v: View; plan?: Plan; dispatch: (a: Action) => void }) {
  const { t } = useText(), g = gateOf(s, v), sig = signatureOf(s, v, plan)
  const done = !!checkedOn(s, v, plan), stale = !!s.approved && !done
  const auto = (['scans', 'entries', 'health', 'safety', 'stop'] as const).filter(k => g[k] !== undefined)
  return (
    <section className={`card approve${done ? ' done' : ''}`}>
      <header><h2>{t('gate.title')}</h2></header>
      {done ? (
        <p className="fine"><Icon name="check" size={18} />{t('gate.done')}</p>
      ) : <>
        {stale && <p className="warn"><Icon name="alert" size={18} /><span>{t('gate.changed')}</span></p>}
        <ul className="gate">
          <li className={g.person ? 'ok' : 'open'}><label className="tick"><input type="checkbox" checked={g.person} disabled={!v.birthSure} onChange={e => dispatch({ do: 'set', value: { personOk: e.target.checked } })} />{t('gate.person')}</label></li>
          {auto.map(k => <li key={k} className={g[k] ? 'ok' : 'open'}>{g[k] ? <Icon name="check" size={18} /> : <span className="dot" aria-hidden="true" />}<span>{t(`gate.${k}`)}{!g[k] && <small>{t('gate.left')}</small>}</span></li>)}
        </ul>
        <button type="button" className="primary" disabled={!ready(g)} onClick={() => dispatch({ do: 'set', value: { approved: sig } })}><Icon name="check" size={18} />{t('gate.approve')}</button>
        <small className="prelim">{t('gate.handover')}</small>
      </>}
    </section>
  )
}
