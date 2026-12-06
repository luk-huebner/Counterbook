/** The customer's own page. Stored only in this browser, only after the customer said yes, deleted with one button. */
import { addMonths, addYears, type Iso } from '../engine/dates.ts'
import { GROUPS, type Antigen, type Canton, type Dose, type Facts, type GroupId } from '../engine/index.ts'
import { ANTIGENS } from '../engine/groups.ts'
import { CHOICES } from '../data/products.ts'
import { spread } from '../reader/parse.ts'
import type { Trip } from './trip.ts'

/** booster: tetanus or TBE given after a complete basic series, as the pharmacy or the person said. */
/** proof: a photo of the confirmation the person got after the vaccination, kept on this phone (its id, below 0). */
export interface DiaryDose { group: GroupId; date: Iso; by: 'pharmacy' | 'me'; booster?: boolean; proof?: number }
/** A dose as the code carries it: proof only says that the person has the photo on the phone. */
export type CodeDose = Omit<DiaryDose, 'proof'> & { proof?: number | boolean }
/**
 * An entry read on this phone from a photo of the person's booklet and looked over by the person.
 * Only the vaccination itself: no name, no date of birth. The pharmacy compares it with the booklet before it counts.
 * photo: the photo's id in pages.
 */
export interface BookEntry { label: string; antigens: Antigen[]; date?: Iso; precision: 'day' | 'month' | 'year'; unsure?: boolean; photo: number }
/** pages: the booklet photos in the order they were taken; the photos themselves stay in this browser (shelf.ts). */
/** trip: a trip abroad the person wants advice for, where exactly included. */
/** firstName, name: only when the person typed them; kept on this phone and carried in the code shown at the pharmacy. */
export interface Diary { v: 1; firstName?: string; name?: string; age?: number; sex?: 'f' | 'm'; canton?: Canton; facts?: Facts; doses: DiaryDose[]; visits: { date: Iso; groups: GroupId[] }[]; since: Iso; book?: BookEntry[]; pages?: number[]; trip?: Trip }

const KEY = 'counterbook-diary'
/** A name as typed: one line, no control characters, at most 60 characters; nothing when empty or not text. */
export const cleanName = (x: unknown): string | undefined =>
  typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).trim() || undefined : undefined
/** Booklet entries as written by this page; anything else is left out. */
const bookOk = (x: Diary): Diary => ({ ...x, doses: x.doses.map(d => (d.proof === undefined || typeof d.proof === 'number' ? d : { ...d, proof: undefined })), book: Array.isArray(x.book) ? x.book.filter(e => typeof e?.label === 'string' && Array.isArray(e.antigens) && typeof e.photo === 'number') : undefined, pages: Array.isArray(x.pages) ? x.pages.filter(n => typeof n === 'number') : undefined, trip: x.trip && Array.isArray(x.trip.kinds) ? x.trip : undefined, firstName: cleanName(x.firstName), name: cleanName(x.name) })
export function loadDiary(): Diary | undefined {
  try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Diary | null; return x?.v === 1 && Array.isArray(x.doses) && Array.isArray(x.visits) ? bookOk(x) : undefined } catch { return }
}
export const saveDiary = (d: Diary) => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* private mode */ } }
export const deleteDiary = () => { try { localStorage.removeItem(KEY) } catch { /* private mode */ } }

// Not saved yet: what was entered stays in this tab and goes when the tab is closed.
const DRAFT = 'counterbook-diary-draft'
const fine = (x: unknown[]): DiaryDose[] => x.filter((d): d is DiaryDose => typeof (d as DiaryDose)?.date === 'string' && typeof (d as DiaryDose).group === 'string')
/** The page as entered in this tab, before the person keeps it on the phone. An older draft held only the doses. */
export function loadDraftDiary(today: Iso): Diary | undefined {
  try {
    const x = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Diary | unknown[] | null
    if (Array.isArray(x)) return x.length ? { v: 1, doses: fine(x), visits: [], since: today } : undefined
    return x?.v === 1 && Array.isArray(x.doses) && Array.isArray(x.visits) ? bookOk({ ...x, doses: fine(x.doses) }) : undefined
  } catch { return }
}
export const keepDraftDiary = (d?: Diary) => { try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT) } catch { /* private mode */ } }
/** The doses entered in this tab, for the customer's code. */
export const loadDraft = (): DiaryDose[] => loadDraftDiary('2026-12-05')?.doses ?? []

/** The vaccine a customer means when they enter "flu" or "tetanus" themselves. */
const LABEL: Record<GroupId, string> = { flu: 'Grippe', covid: 'Covid-19', rsv: 'RSV', zoster: 'Herpes zoster', pneumo: 'Pneumokokken-Konjugat', dtp: 'dTpa', tbe: 'FSME', mening: 'Meningokokken ACWY' }
const shot = (id: string, date: Iso, label: string): Dose => ({ id, dates: [date], precision: 'day', antigens: CHOICES.find(x => x.label === label)!.antigens, label })
/**
 * A dose from the customer's phone at the counter: only the customer's word until the pharmacist confirms it, also when
 * a pharmacy's code put it there or the person has a photo of the confirmation; both are said next to it.
 */
export const phoneDose = (x: CodeDose, i: number): Dose => ({
  ...shot(`phone${i}`, x.date, LABEL[x.group]), reported: true, from: 'phone', ...(x.by === 'pharmacy' ? { byPharmacy: true } : {}), ...(x.proof ? { proof: true } : {}),
})
/** An entry the phone read from a booklet photo, at the counter: it counts once the pharmacist compared it with the booklet or the photo. photo: its number on the phone. */
export const bookDose = (x: BookEntry, i: number): Dose => ({
  id: `book${i}`, dates: x.date ? spread({ iso: x.date, precision: x.precision }) : [], precision: x.precision, antigens: x.antigens, label: x.label,
  reported: true, from: 'phone', ...(x.photo ? { photo: x.photo } : {}), ...(x.unsure ? { unsure: true } : {}), // photo 0: typed in by the person, not read
})
/** The booklet entries as the profile's chart shows them: one dot per vaccine group. Tetanus counts for the tetanus line, as at the counter. */
const LANE: Record<GroupId, Antigen[]> = { ...(Object.fromEntries(GROUPS.map(g => [g, ANTIGENS[g]])) as Record<GroupId, Antigen[]>), dtp: ['T'] }
export const bookLanes = (book: BookEntry[] = []): { group: GroupId; date: Iso }[] =>
  book.flatMap(x => (x.date ? GROUPS.filter(g => x.antigens.some(a => LANE[g].includes(a))).map(group => ({ group, date: x.date! })) : []))

/**
 * What the rules see. The doses on this phone are the person's own record, so they count as given.
 * The phone knows nothing before them: a booster stands for a complete basic series earlier, which is added
 * for the calculation only (tetanus with polio at school age, TBE three doses twelve years before), never shown.
 */
export function dosesFor(d: Pick<Diary, 'doses'>, birth: Iso): Dose[] {
  const out = d.doses.map((x, i) => shot(`diary${i}`, x.date, LABEL[x.group]))
  const dtp = d.doses.find(x => x.group === 'dtp' && x.booster), tbe = d.doses.find(x => x.group === 'tbe' && x.booster)
  if (dtp) out.push(...[84, 86, 96].map((mo, i) => shot(`base-dtp${i}`, addMonths(birth, mo), 'dTpa-IPV')))
  if (tbe) out.push(...[0, 1, 6].map((mo, i) => shot(`base-tbe${i}`, addMonths(addYears(tbe.date, -12), mo), 'FSME')))
  return out
}

/** Given at the pharmacy today. Tetanus or TBE without a later date in the plan was the last dose needed, so it counts as a booster. */
export const fromPharmacy = (given: GroupId[], visit: Iso, visits: Diary['visits']): DiaryDose[] =>
  given.map(group => ({ group, date: visit, by: 'pharmacy' as const, ...((group === 'dtp' || group === 'tbe') && !visits.some(v => v.date > visit && v.groups.includes(group)) ? { booster: true } : {}) }))

/** Adds what came in. A dose already there is not doubled; a new plan replaces the old one. */
export function merge(old: Diary | undefined, add: Partial<Omit<Diary, 'v'>>, today: Iso): Diary {
  const base: Diary = old ?? { v: 1, doses: [], visits: [], since: today }
  const doses = [...base.doses]
  for (const x of add.doses ?? []) if (!doses.some(y => y.group === x.group && y.date === x.date)) doses.push(x)
  const keep = Object.fromEntries(Object.entries(add).filter(([k, v]) => v !== undefined && k !== 'doses'))
  return { ...base, ...keep, v: 1, doses: doses.sort((a, b) => (a.date < b.date ? -1 : 1)) }
}

/** "in 12 days", "in 4 months", "in 9 years" */
export function countdown(from: Iso, to: Iso): { key: 'diary.inDays' | 'diary.inMonths' | 'diary.inYears'; n: number } {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5)
  return days < 60 ? { key: 'diary.inDays', n: days } : days < 730 ? { key: 'diary.inMonths', n: Math.round(days / 30.44) } : { key: 'diary.inYears', n: Math.round(days / 365.25) }
}
/** The same span as a number and its unit, for the ring: "12 days", "4 months", "9 years". */
export function span(from: Iso, to: Iso): { key: 'diary.days' | 'diary.months' | 'diary.years'; n: number } {
  const c = countdown(from, to)
  return { key: c.key === 'diary.inDays' ? 'diary.days' : c.key === 'diary.inMonths' ? 'diary.months' : 'diary.years', n: c.n }
}
