import { useEffect, useRef, useState } from 'react'
import { addDays, fmt } from '../engine/dates.ts'
import { GROUPS, type GroupId } from '../engine/index.ts'
import { TODAY } from './state.ts'
import { useText } from './text.tsx'
import { Icon } from './icons.tsx'
import { merge, type Diary, type DiaryDose } from './diary.ts'
import { PickPhotos } from './Photo.tsx'
import { prepare } from './photo.ts'
import { heldPhoto, hold, keepHeld, letGo } from './shelf.ts'

type Phase = 'what' | 'when' | 'glow' | 'done'
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * "I got vaccinated": two steps and a moment of light. What is due next, the pharmacy works out at the next visit.
 * A photo of the confirmation the person got can go with it: it stays on this phone, to be shown at the counter.
 */
export function Got({ d, commit, kept, onClose }: { d: Diary; commit: (d: Diary) => void; kept: boolean; onClose: () => void }) {
  const { t, short } = useText(), ref = useRef<HTMLDialogElement>(null)
  const [phase, setPhase] = useState<Phase>('what'), [g, setG] = useState<GroupId>(), [booster, setBooster] = useState<boolean>()
  const [day, setDay] = useState<'today' | 'yesterday' | 'other'>('today'), [other, setOther] = useState('')
  const [after, setAfter] = useState<DiaryDose>()
  const [proof, setProof] = useState<{ id: number; url: string }>(), [taking, setTaking] = useState(false), saved = useRef(false)
  const take = async (files: File[]) => {
    if (!files[0]) return
    setTaking(true)
    try {
      const blob = await prepare(files[0]), id = -Date.now()
      if (proof) letGo(proof.id)
      hold(id, blob)
      setProof({ id, url: heldPhoto(id)!.url })
    } finally { setTaking(false) }
  }
  useEffect(() => { ref.current?.showModal() }, [])
  const kind = g === 'dtp' || g === 'tbe'
  const date = day === 'today' ? TODAY : day === 'yesterday' ? addDays(TODAY, -1) : other
  const ok = /^\d{4}-\d\d-\d\d$/.test(date) && date <= TODAY && date >= '1940-01-01'
  const save = () => {
    const dose: DiaryDose = { group: g!, date, by: 'me', ...(kind && booster ? { booster: true } : {}), ...(proof ? { proof: proof.id } : {}) }
    let next = merge(d, { doses: [dose] }, TODAY)
    if (proof) {
      // the same vaccine on the same day was there already: the photo goes with it, unless it has one
      next = { ...next, doses: next.doses.map(y => (y.group === dose.group && y.date === dose.date && y.proof === undefined ? { ...y, proof: proof.id } : y)) }
      if (!next.doses.some(y => y.proof === proof.id)) letGo(proof.id)
      else if (kept) keepHeld()
    }
    saved.current = true
    commit(next); setAfter(dose); setPhase(still() ? 'done' : 'glow')
  }
  const close = () => ref.current?.close()
  return (
    <dialog ref={ref} className={`got ${phase}`} onClose={() => { if (proof && !saved.current) letGo(proof.id); onClose() }} aria-label={t('diary.got')}>
      {phase === 'what' || phase === 'when' ? (
        <div className="got-sheet">
          <button type="button" className="close" onClick={close} aria-label={t('close')}><Icon name="cross" /></button>
          {phase === 'what' ? <>
            <h2>{t('diary.gotWhat')}</h2>
            <div className="got-chips">{GROUPS.map(x => <button key={x} type="button" aria-pressed={g === x} onClick={() => { setG(x); setBooster(undefined) }}>{short(x)}</button>)}</div>
            {kind && <>
              <h3>{t('diary.gotKind')}</h3>
              <div className="two got-kind">
                <button type="button" aria-pressed={booster === true} onClick={() => setBooster(true)}><b>{t('diary.gotBooster')}</b><span>{t('diary.gotBoosterHint')}</span></button>
                <button type="button" aria-pressed={booster === false} onClick={() => setBooster(false)}><b>{t('diary.gotFirst')}</b><span>{t('diary.gotFirstHint')}</span></button>
              </div>
            </>}
            <button type="button" className="primary go-on" disabled={!g || (kind && booster === undefined)} onClick={() => setPhase('when')}>{t('start.go')}<Icon name="arrow" size={18} /></button>
          </> : <>
            <h2>{t('diary.gotWhen')}</h2>
            <div className="got-chips">{(['today', 'yesterday', 'other'] as const).map(x => (
              <button key={x} type="button" aria-pressed={day === x} onClick={() => setDay(x)}>{t(x === 'today' ? 'plan.today' : x === 'yesterday' ? 'diary.gotYesterday' : 'diary.gotOther')}</button>
            ))}</div>
            {day === 'other' && <input type="date" className="num" value={other} max={TODAY} min="1940-01-01" aria-label={t('diary.date')} onChange={e => setOther(e.target.value)} />}
            <h3>{t('got.proof')}</h3>
            <p className="where">{t('got.proofHint')}</p>
            {proof
              ? <div className="got-proof"><img src={proof.url} alt={t('diary.proof')} /><button type="button" className="link" onClick={() => { letGo(proof.id); setProof(undefined) }}>{t('scan.remove')}</button></div>
              : <PickPhotos onFiles={files => void take(files)} className="button got-photo" disabled={taking}><Icon name="camera" size={18} />{t('got.proofAdd')}</PickPhotos>}
            <div className="got-do">
              <button type="button" onClick={() => setPhase('what')} aria-label={t('back')}><Icon name="back" /></button>
              <button type="button" className="primary go-on" disabled={!ok} onClick={save}><Icon name="check" size={18} />{t('diary.gotSave')}</button>
            </div>
          </>}
        </div>
      ) : phase === 'glow' ? (
        <div className="got-glow" onClick={() => setPhase('done')}>
          <Glow onEnd={() => setPhase('done')} />
          <p className="got-skip">{t('diary.gotSkip')}</p>
        </div>
      ) : after && <Done dose={after} close={close} />}
    </dialog>
  )
}

/** The dose is on the page. No verdict of its own: the pharmacy checks what is due. */
function Done({ dose, close }: { dose: DiaryDose; close: () => void }) {
  const { t, group } = useText()
  return (
    <div className="got-done" aria-live="polite">
      <p className="got-kicker"><Icon name="check" size={18} />{t('diary.added')} · <span className="num">{fmt(dose.date)}</span></p>
      <h2>{group(dose.group)}</h2>
      <p className="got-line">{t('diary.gotNext')}</p>
      <button type="button" className="got-finish" onClick={close}>{t('diary.finish')}</button>
    </div>
  )
}

/**
 * Particles drift into a sphere of light, which then opens softly. About two seconds, canvas only.
 * A tap skips it; with reduced motion it is never shown.
 */
function Glow({ onEnd }: { onEnd: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), end = useRef(onEnd)
  end.current = onEnd
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')
    if (!ctx) { end.current(); return }
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); ctx.scale(dpr, dpr)
    const cx = w / 2, cy = h * .44, R = Math.min(w, h) * .085, far = Math.hypot(w, h) * .62
    const TONES = ['221,240,232', '140,203,180', '41,163,124', '255,255,255']
    const dots = Array.from({ length: 72 }, () => {
      const a = Math.random() * Math.PI * 2, r = far * (.75 + Math.random() * .35)
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, at: Math.random() * .75, len: .55 + Math.random() * .4, size: 1.2 + Math.random() * 2.4, bend: (Math.random() - .5) * .9, tone: TONES[Math.floor(Math.random() * TONES.length)] }
    })
    const OPEN = 1.45, ALL = 2.15
    let raf = 0, t0 = 0
    const frame = (now: number) => {
      t0 ||= now
      const s = (now - t0) / 1000, open = Math.min(1, Math.max(0, (s - OPEN) / (ALL - OPEN))), soft = open * open * (3 - 2 * open)
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      // the sphere gathers what arrives, then grows into a wash of light
      const filled = dots.filter(p => s > p.at + p.len).length / dots.length
      const r = R * (.75 + .45 * filled) * (1 + soft * 5)
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.8)
      halo.addColorStop(0, `rgba(240,250,246,${.95 - soft * .75})`)
      halo.addColorStop(.28, `rgba(140,203,180,${.6 - soft * .45})`)
      halo.addColorStop(.6, `rgba(23,168,123,${.22 - soft * .18})`)
      halo.addColorStop(1, 'rgba(3,16,12,0)')
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, r * 2.8, 0, Math.PI * 2); ctx.fill()
      for (const p of dots) {
        const k = (s - p.at) / p.len
        if (k <= 0 || k >= 1) continue
        const e = k * k, side = Math.sin(e * Math.PI) * p.bend
        const x = p.x + (cx - p.x) * e - (cy - p.y) * side * .35, y = p.y + (cy - p.y) * e + (cx - p.x) * side * .35
        const size = p.size * (1 - .55 * e)
        ctx.fillStyle = `rgba(${p.tone},${.12 + .25 * e})`; ctx.beginPath(); ctx.arc(x, y, size * 3, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = `rgba(${p.tone},${.55 + .45 * e})`; ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill()
      }
      // opening: a thin ring of light widens and fades, no pieces fly out
      if (open > 0) {
        ctx.strokeStyle = `rgba(221,240,232,${.55 * (1 - soft)})`; ctx.lineWidth = 2 * (1 - soft) + .5
        ctx.beginPath(); ctx.arc(cx, cy, R * (1.2 + soft * 7), 0, Math.PI * 2); ctx.stroke()
      }
      ctx.globalCompositeOperation = 'source-over'
      if (s < ALL) raf = requestAnimationFrame(frame); else end.current()
    }
    raf = requestAnimationFrame(frame)
    // a phone saving power may slow the frames down: the result comes in any case
    const guard = setTimeout(() => end.current(), (ALL + .9) * 1000)
    return () => { cancelAnimationFrame(raf); clearTimeout(guard) }
  }, [])
  return <canvas ref={ref} className="got-canvas" aria-hidden="true" />
}
