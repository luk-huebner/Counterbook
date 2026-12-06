import { useEffect, useRef, useState } from 'react'
import QR from 'qrcode'
import type { Action, State } from './state.ts'
import type { Status } from './net.ts'
import { useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { PickPhotos, TOUCH } from './Photo.tsx'
import { AskBox } from './Ask.tsx'
import { loadDiary } from './diary.ts'
import { CUSTOMER_CHECK } from './flags.ts'

/** Two ways in: the customer who wants a vaccination, and the pharmacy team at the counter. */
export function Start({ s, dispatch, net, onFiles, onSample }: { s: State; dispatch: (a: Action) => void; net?: Status | 'key' | 'offline'; onFiles: (f: File[]) => void; onSample: (names: string[]) => void }) {
  const { t } = useText(), [over, setOver] = useState(false), ok = typeof net === 'object' && net.reader, diary = loadDiary()
  // photos of one booklet share the beginning of their file name: B1_Meier_p1-2.jpg
  const samples = new Map<string, string[]>()
  if (typeof net === 'object') for (const f of net.samples) { const k = f.replace(/_p[\d-]+\.jpe?g$/i, ''); samples.set(k, [...(samples.get(k) ?? []), f]) }
  return (
    <main className="start">
      <h1>{t('home.title')}</h1>
      <div className="ways">
        <section className="way me">
          <span className="way-icon"><Icon name="person" size={26} /></span>
          <h2>{t('home.me')}</h2>
          {CUSTOMER_CHECK ? <>
            <p>{t('home.meHint')}</p>
            <a className="button primary huge" href="#/check">{t('home.meStart')}<Icon name="arrow" size={22} /></a>
            {diary && <a className="button" href="#/me"><Icon name="calendar" size={18} />{t('diary.open')}</a>}
          </> : <>
            <p>{t('home.profileHint')}</p>
            <a className="button primary huge" href="#/me">{t(diary ? 'diary.openProfile' : 'home.profileStart')}<Icon name="arrow" size={22} /></a>
          </>}
        </section>
        <section className={`way pro${over ? ' over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files].filter(x => x.type.startsWith('image/')); if (f.length && ok) onFiles(f) }}>
          <span className="way-icon"><Icon name="book" size={26} /></span>
          <h2>{t('home.pro')}</h2>
          <p>{t('home.proHint')}</p>
          <PickPhotos onFiles={onFiles} camera className="button primary huge" disabled={!ok}><Icon name="camera" size={24} />{t('start.scan')}</PickPhotos>
          <p className="where">{t('start.scanHint')}{!TOUCH && <> · {t('start.drop')}</>}</p>
          {TOUCH && <PickPhotos onFiles={onFiles} className="link" disabled={!ok}>{t('start.files')}</PickPhotos>}
          {net === 'offline' && <p className="warn"><Icon name="alert" size={18} /><span>{t('start.offline')}</span></p>}
          {net === 'key' && <p className="warn"><Icon name="alert" size={18} /><span>{t('start.key')}</span></p>}
          {typeof net === 'object' && !net.reader && <p className="warn"><Icon name="alert" size={18} /><span>{t('start.noReader')}</span></p>}
          <ScanCode />
          <div className="manual"><h3>{t('start.manual')}</h3><p className="where">{t('start.manualHint')}</p><AskBox s={s} dispatch={dispatch} big /></div>
          {samples.size > 0 && ok && (
            <div className="samples"><h3>{t('start.samples')}</h3><div className="chips">{[...samples].map(([k, f]) => <button key={k} type="button" className="chip" onClick={() => onSample(f)}>{k.replace(/_/g, ' ')}</button>)}</div></div>
          )}
          {typeof net === 'object' && net.lan.length > 0 && <PhoneCode status={net} />}
        </section>
      </div>
      <p className="where">{t('start.private')} {t('start.fictional')}</p>
    </main>
  )
}

interface Detector { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
declare global { interface Window { BarcodeDetector?: new (o: { formats: string[] }) => Detector } }

/** The customer's code: read with this camera where the browser can, otherwise with the phone's own camera app. */
function ScanCode() {
  const { t } = useText(), [open, setOpen] = useState(false)
  return (
    <div className="scan-code">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="qr" size={20} />{t('home.scanCode')}</button>
      {open && <><p className="where">{t('home.scanHint')}</p>{window.BarcodeDetector && <Camera />}</>}
    </div>
  )
}
function Camera() {
  const { t } = useText(), video = useRef<HTMLVideoElement>(null), [fail, setFail] = useState(false)
  useEffect(() => {
    let stream: MediaStream | undefined, timer = 0, off = false
    const media = navigator.mediaDevices
    if (!media?.getUserMedia || !window.BarcodeDetector) { setFail(true); return }
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
    media.getUserMedia({ video: { facingMode: 'environment' } }).then(got => {
      if (off) { got.getTracks().forEach(x => x.stop()); return }
      stream = got
      if (video.current) { video.current.srcObject = got; void video.current.play() }
      const look = async () => {
        if (off || !video.current) return
        try {
          const found = (await detector.detect(video.current)).map(x => x.rawValue).find(x => x.includes('#/c/'))
          if (found) { location.hash = found.slice(found.indexOf('#/c/')); return }
        } catch { /* try the next frame */ }
        timer = window.setTimeout(() => void look(), 250)
      }
      void look()
    }).catch(() => setFail(true))
    return () => { off = true; clearTimeout(timer); stream?.getTracks().forEach(x => x.stop()) }
  }, [])
  return fail ? <p className="warn"><Icon name="alert" size={18} /><span>{t('home.cameraFail')}</span></p> : <video ref={video} className="camera" muted playsInline aria-label={t('home.camera')} />
}

function PhoneCode({ status }: { status: Status }) {
  const { t } = useText(), [open, setOpen] = useState(false), ref = useRef<HTMLCanvasElement>(null)
  const url = `http://${status.lan[0]}:${location.port}/?k=${status.key}`
  useEffect(() => { if (open && ref.current) void QR.toCanvas(ref.current, url, { margin: 2, width: 200, color: { dark: '#141414', light: '#ffffff' } }) }, [open, url])
  return (
    <div className="phone">
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="phone" size={18} />{t('phone')}</button>
      {open && <div className="phone-code"><canvas ref={ref} width={200} height={200} /><p>{t('phoneHint')}<br /><code>{url}</code></p></div>}
    </div>
  )
}
