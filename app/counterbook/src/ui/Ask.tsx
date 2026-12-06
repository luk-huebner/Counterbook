import { useState } from 'react'
import { understand } from './ask.ts'
import type { Action, State } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'

/** Free text in, questions and answers out. Works without a language model. */
export function AskBox({ s, dispatch, big }: { s: State; dispatch: (a: Action) => void; big?: boolean }) {
  const { t } = useText(), [text, setText] = useState('')
  return (
    <form className={big ? 'ask big-ask' : 'ask'} onSubmit={e => { e.preventDefault(); const q = text.trim(); if (!q) return; dispatch({ do: 'ask', text: q, asked: understand(q, s.visit) }); setText('') }}>
      <input value={text} onChange={e => setText(e.target.value)} placeholder={t('start.askExample')} aria-label={t('start.ask')} autoComplete="off" enterKeyHint="go" />
      <button type="submit" className={big ? 'primary' : ''} disabled={!text.trim()}>{t('start.go')}</button>
    </form>
  )
}

/** Says back what was understood, what was not, and what lies outside. */
export function Understood({ s }: { s: State }) {
  const { t, short } = useText(), a = s.asked
  if (!a || (!s.focus.length && !a.rest.length && !a.outside.length)) return null
  return (
    <div className="understood">
      {s.focus.length > 0 && <p><b>{t('ask.understood')}<Colon /></b> {t('ask.asks', { list: s.focus.map(short).join(', ') })}</p>}
      {a.outside.map(x => <p key={x} className="warn"><Icon name="alert" size={18} /><span>{t(`ask.outside.${x}`)}</span></p>)}
      {a.rest.length > 0 && <p className="warn"><Icon name="alert" size={18} /><span><b>{t('ask.notUnderstood')}<Colon /></b> {a.rest.join(', ')}</span></p>}
    </div>
  )
}
