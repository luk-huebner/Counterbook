import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Box } from '../reader/parse.ts'
import type { Photo } from './state.ts'
import { Colon, useText } from './text.tsx'
import { Icon } from './icons.tsx'

/** A piece of a page, cut out by the browser from the photo in memory. */
export function Crop({ photo, box, pad = 0.25, className = '' }: { photo?: Photo; box?: Box; pad?: number; className?: string }) {
  const { t } = useText()
  if (!photo?.view || !photo.raw || !box || !box.w || !box.h) return null
  const { width, height } = photo.raw, p = box.h * pad
  const x = Math.max(0, box.x - p), y = Math.max(0, box.y - p), w = Math.min(width - x, box.w + 2 * p), h = Math.min(height - y, box.h + 2 * p)
  return (
    <span className={`crop ${className}`} style={{ aspectRatio: `${w} / ${h}` }}>
      <img src={photo.view} alt={t('scan.photo', { n: '' })} style={{ width: `${(width / w) * 100}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }} />
    </span>
  )
}

export function Strip({ photos, onAdd, onDrop, onRetry, busy, startedAt, seconds, entries, children }: { photos: Photo[]; onAdd: (f: File[]) => void; onDrop: (id: number) => void; onRetry: (p: Photo) => void; busy: boolean; startedAt: number; seconds?: number; entries: number; children?: ReactNode }) {
  const { t, num } = useText()
  const [big, setBig] = useState<Photo>()
  const done = photos.filter(p => p.status !== 'reading').length
  return (
    <section className="strip">
      <ul className="thumbs">
        {photos.map((p, i) => (
          <li key={p.id} className={`thumb ${p.status}`}>
            <button type="button" onClick={() => p.view && setBig(p)} aria-label={t('scan.photo', { n: i + 1 })}>
              {p.view ? <img src={p.view} alt="" /> : <Icon name={p.status === 'failed' ? 'alert' : 'images'} size={24} />}
            </button>
            {p.status !== 'reading' && <button type="button" className="drop" onClick={() => onDrop(p.id)} aria-label={`${t('scan.remove')} ${i + 1}`} title={t('scan.remove')}><Icon name="cross" size={14} /></button>}
          </li>
        ))}
        <li className="thumb add"><PickPhotos onFiles={onAdd} className="thumb-add"><Icon name="plus" /><span>{t('scan.add')}</span></PickPhotos></li>
      </ul>
      <p className="scan-state" role="status">
        {busy ? <><span className="spinner" />{t('scan.reading', { n: Math.min(done + 1, photos.length), of: photos.length })} · <Clock since={startedAt} /></>
          : seconds !== undefined && photos.length > 0 && <>{t('scan.done', { n: entries, s: num(seconds) })}</>}
      </p>
      {photos.map((p, i) => p.status === 'failed' && (
        <p key={p.id} className="warn"><Icon name="alert" size={18} /><span><b>{t('scan.photo', { n: i + 1 })}<Colon /></b> {t('scan.failed')}</span>{p.blob && <button type="button" className="link" onClick={() => onRetry(p)}>{t('scan.retry')}</button>}</p>
      ))}
      {children}
      {big && <Big photo={big} onClose={() => setBig(undefined)} />}
    </section>
  )
}

export function Big({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useText()
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="big" onClose={onClose} onClick={e => e.target === ref.current && ref.current?.close()}>
      <button type="button" className="close" onClick={() => ref.current?.close()} aria-label={t('close')}><Icon name="cross" /></button>
      <div className="big-scroll"><img src={photo.view} alt={t('scan.photo', { n: '' })} /></div>
    </dialog>
  )
}

function Clock({ since }: { since: number }) {
  const [now, set] = useState(() => performance.now())
  useEffect(() => { const i = setInterval(() => set(performance.now()), 100); return () => clearInterval(i) }, [])
  return <span className="num">{Math.max(0, (now - since) / 1000).toFixed(1)} s</span>
}

/** A label that opens the camera on phones and the file dialog elsewhere. */
export function PickPhotos({ onFiles, camera, className, children, disabled }: { onFiles: (f: File[]) => void; camera?: boolean; className?: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className={className} data-disabled={disabled || undefined}>
      <input type="file" accept="image/*" multiple={!camera || !TOUCH} {...(camera && TOUCH ? { capture: 'environment' as const } : {})} disabled={disabled} className="sr"
        onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f) }} />
      {children}
    </label>
  )
}
// outside a browser (the tests import the screens' helpers) there is no pointer to ask
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
