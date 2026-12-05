/** The patient's copy: only what is due and why, no name, no date of birth. It travels inside the link itself. */
import { CANTONS, GROUPS, LANGS, type Canton, type Due, type GroupId, type GroupResult, type Lang, type Msg, type Pay, type Plan, type Verdict } from '../engine/index.ts'
import type { Iso } from '../engine/dates.ts'
import { PASSAGES, type PassageId } from '../data/passages.ts'
import { ENGINE } from '../i18n/engine.ts'

export type HandBucket = 'due' | 'later' | 'info' | 'ok'
export interface HandItem { group: GroupId; bucket: HandBucket; date?: Iso; doses: number; verdict: Verdict; now: Pay; later: Pay; headline?: Msg; why?: Msg; cites: PassageId[] }
export interface Hand { lang: Lang; canton: Canton; visit: Iso; items: HandItem[]; visits: { date: Iso; groups: GroupId[] }[]; /** Given at this visit, confirmed by the pharmacist. */ given?: GroupId[]
  /** The day the pharmacist checked the sheet; without it the sheet is preliminary. */
  checked?: Iso }

let last: { code: string; lang: Lang } | undefined
/** The sheet this phone opened last, for the way back from the map and for the language. Memory only. */
export const lastHand = () => last
export const rememberHand = (code: string, lang: Lang) => { last = { code, lang } }

const BUCKETS = ['due', 'later', 'info', 'ok'] as const, VERDICTS = ['yes', 'check', 'order', 'doctor'] as const, PAYS = ['covered', 'order', 'self', 'never', 'check'] as const
const bucket = (d: Due, visit: Iso): HandBucket | undefined => (d.status === 'booster' || d.status === 'catchup' ? ((d.from ?? visit) > visit ? 'later' : 'due') : d.status === 'none' ? undefined : d.status)

export function makeHand(groups: GroupResult[], plan: Plan | undefined, skip: GroupId[], lang: Lang, canton: Canton, visit: Iso, given: GroupId[] = [], checked?: Iso): Hand {
  return {
    lang, canton, visit, given, ...(checked ? { checked } : {}),
    items: groups.flatMap(g => {
      const b = bucket(g.due, visit)
      if (!b || skip.includes(g.group)) return []
      return [{ group: g.group, bucket: b, date: g.due.from, doses: g.due.doses, verdict: g.permission.verdict, now: g.payment.now, later: g.payment.later, ...(b === 'due' || b === 'later' ? { why: g.due.why[0], cites: g.due.cites.flatMap(c => ('id' in c ? [c.id] : [])).slice(0, 1) } : { headline: g.due.headline, cites: [] }) }]
    }),
    visits: (plan?.visits ?? []).map(v => ({ date: v.date, groups: v.items.map(i => i.group) })),
  }
}

// ---- as short as possible, so that the QR code stays easy to scan
type Small = [string, unknown?]
const small = (m?: Msg): Small | 0 => (m ? (m.p ? [m.k, Object.fromEntries(Object.entries(m.p).map(([k, v]) => [k, typeof v === 'object' ? small(v) : v]))] : [m.k]) : 0)
function big(x: unknown): Msg | undefined {
  if (!Array.isArray(x) || typeof x[0] !== 'string' || !(x[0] in ENGINE)) return
  const p = x[1] && typeof x[1] === 'object' ? Object.fromEntries(Object.entries(x[1] as object).map(([k, v]) => [k, Array.isArray(v) ? big(v) ?? '' : String(v)])) : undefined
  return { k: x[0] as Msg['k'], ...(p ? { p } : {}) }
}
const day = (d?: Iso) => (d ? d.replaceAll('-', '') : 0), iso = (d: unknown) => (/^\d{8}$/.test(String(d)) ? String(d).replace(/(....)(..)(..)/, '$1-$2-$3') : undefined)

async function pipe(bytes: Uint8Array<ArrayBuffer>, s: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer())
}
export async function pack(h: Hand): Promise<string> {
  const data = [2, LANGS.indexOf(h.lang), CANTONS.indexOf(h.canton), day(h.visit),
    h.items.map(i => [GROUPS.indexOf(i.group), BUCKETS.indexOf(i.bucket), day(i.date), i.doses, VERDICTS.indexOf(i.verdict), PAYS.indexOf(i.now), PAYS.indexOf(i.later), small(i.headline), small(i.why), ...i.cites]),
    h.visits.map(v => [day(v.date), ...v.groups.map(g => GROUPS.indexOf(g))]), (h.given ?? []).map(g => GROUPS.indexOf(g)), day(h.checked)]
  return zip(data)
}
/** Any small piece of data as a short text for a link: JSON, deflated, base64url. */
export async function zip(data: unknown): Promise<string> {
  const z = await pipe(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate-raw'))
  return btoa(String.fromCharCode(...z)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
export async function unzip(code: string): Promise<unknown> {
  const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'))))
}
/** Returns nothing when the link is damaged; everything in it is checked before it is shown. */
export async function unpack(code: string): Promise<Hand | undefined> {
  try {
    const d = await unzip(code) as unknown[]
    const visit = iso(d[3])
    if (d[0] !== 2 || !visit) return
    const items = (d[4] as unknown[][]).map(x => ({ group: GROUPS[x[0] as number], bucket: BUCKETS[x[1] as number], date: iso(x[2]), doses: Number(x[3]) || 0, verdict: VERDICTS[x[4] as number], now: PAYS[x[5] as number], later: PAYS[x[6] as number], headline: big(x[7]), why: big(x[8]), cites: x.slice(9).filter((c): c is PassageId => typeof c === 'string' && c in PASSAGES) }))
    if (items.some(i => !i.group || !i.bucket || !i.verdict || !i.now || !i.later || !(i.headline || i.bucket === 'due' || i.bucket === 'later'))) return
    const visits = (d[5] as unknown[][]).map(([date, ...g]) => ({ date: iso(date)!, groups: g.map(n => GROUPS[n as number]) })).filter(v => v.date && v.groups.every(Boolean))
    const given = Array.isArray(d[6]) ? (d[6] as number[]).map(n => GROUPS[n]).filter(Boolean) : []
    const checked = iso(d[7])
    return { lang: LANGS[d[1] as number] ?? 'de', canton: CANTONS[d[2] as number] ?? 'ZH', visit, items, visits, given, ...(checked ? { checked } : {}) }
  } catch { return }
}

const stamp = (d: Iso) => d.replaceAll('-', '')
const esc = (s: string) => s.replace(/[\;,]/g, '\\$&').replace(/\n/g, '\\n')
export function calendar(h: Hand, title: (g: GroupId[]) => string, note: string): string {
  return ics(h.visits.filter(v => v.date > h.visit).map(v => ({ date: v.date, title: title(v.groups), note })), h.visit)
}
/** All-day events with two reminders: a week and a day before. */
export function ics(list: { date: Iso; title: string; note: string }[], made: Iso): string {
  const next = (d: Iso) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10)
  const alarm = (when: string, text: string) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${when}`, `DESCRIPTION:${esc(text)}`, 'END:VALARM']
  const events = list.flatMap((e, i) => ['BEGIN:VEVENT', `UID:${stamp(e.date)}-${i}@counterbook`, `DTSTAMP:${stamp(made)}T080000Z`, `DTSTART;VALUE=DATE:${stamp(e.date)}`, `DTEND;VALUE=DATE:${stamp(next(e.date))}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.note)}`, ...alarm('-P7D', e.title), ...alarm('-P1D', e.title), 'END:VEVENT'])
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Counterbook//DE', ...events, 'END:VCALENDAR', ''].join('\r\n')
}
