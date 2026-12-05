import { useEffect, useRef, useState } from 'react'
import QR from 'qrcode'
import type { Action, State } from './state.ts'
import type { Status } from './net.ts'
import { useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { PickPhotos, TOUCH } from './Photo.tsx'
import { AskBox } from './Ask.tsx'

export function Start({ s, dispatch, net, onFiles, onSample }: { s: State; dispatch: (a: Action) => void; net?: Status | 'key' | 'offline'; onFiles: (f: File[]) => void; onSample: (names: string[]) => void }) {
  const { t } = useText(), [over, setOver] = useState(false), ok = typeof net === 'object' && net.reader
  // photos of one booklet share the beginning of their file name: B1_Meier_p1-2.jpg
  const samples = new Map<string, string[]>()
  if (typeof net === 'object') for (const f of net.samples) { const k = f.replace(/_p[\d-]+\.jpe?g$/i, ''); samples.set(k, [...(samples.get(k) ?? []), f]) }
  return (
    <main className="start">
      <h1>{t('start.title')}</h1>
      <div className="ways">
        <section className={`way scan${over ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files].filter(x => x.type.startsWith('image/')); if (f.length && ok) onFiles(f) }}>
          <PickPhotos onFiles={onFiles} camera className="button primary huge" disabled={!ok}><Icon name="camera" size={26} />{t('start.scan')}</PickPhotos>
          <p>{t('start.scanHint')}</p>
          {TOUCH ? <PickPhotos onFiles={onFiles} className="link" disabled={!ok}>{t('start.files')}</PickPhotos> : <p className="where">{t('start.drop')}</p>}
          {net === 'offline' && <p className="warn"><Icon name="alert" size={18} /><span>{t('start.offline')}</span></p>}
          {net === 'key' && <p className="warn"><Icon name="alert" size={18} /><span>{t('start.key')}</span></p>}
          {typeof net === 'object' && !net.reader && <p className="warn"><Icon name="alert" size={18} /><span>{t('start.noReader')}</span></p>}
          {samples.size > 0 && ok && (
            <div className="samples"><h2>{t('start.samples')}</h2><div className="chips">{[...samples].map(([k, f]) => <button key={k} type="button" className="chip" onClick={() => onSample(f)}>{k.replace(/_/g, ' ')}</button>)}</div></div>
          )}
        </section>
        <section className="way">
          <h2>{t('start.manual')}</h2>
          <p>{t('start.manualHint')}</p>
          <AskBox s={s} dispatch={dispatch} big />
          {typeof net === 'object' && net.lan.length > 0 && <PhoneCode status={net} />}
        </section>
      </div>
      <p className="where">{t('start.private')} {t('start.fictional')}</p>
    </main>
  )
}

function PhoneCode({ status }: { status: Status }) {
  const { t } = useText(), [open, setOpen] = useState(false), ref = useRef<HTMLCanvasElement>(null)
  const url = `http://${status.lan[0]}:${location.port}/?k=${status.key}`
  useEffect(() => { if (open && ref.current) void QR.toCanvas(ref.current, url, { margin: 2, width: 200, color: { dark: '#142f3e', light: '#ffffff' } }) }, [open, url])
  return (
    <div className="phone">
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="phone" size={18} />{t('phone')}</button>
      {open && <div className="phone-code"><canvas ref={ref} width={200} height={200} /><p>{t('phoneHint')}<br /><code>{url}</code></p></div>}
    </div>
  )
}
