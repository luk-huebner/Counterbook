/** The customer's own page. Stored only in this browser, only after the customer said yes, deleted with one button. */
import type { Iso } from '../engine/dates.ts'
import type { Canton, Dose, Facts, GroupId } from '../engine/index.ts'
import { CHOICES } from '../data/products.ts'

export interface DiaryDose { group: GroupId; date: Iso; by: 'pharmacy' | 'me' }
export interface Diary { v: 1; age?: number; sex?: 'f' | 'm'; canton?: Canton; facts?: Facts; doses: DiaryDose[]; visits: { date: Iso; groups: GroupId[] }[]; since: Iso }

const KEY = 'counterbook-diary'
export function loadDiary(): Diary | undefined {
  try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Diary | null; return x?.v === 1 && Array.isArray(x.doses) && Array.isArray(x.visits) ? x : undefined } catch { return }
}
export const saveDiary = (d: Diary) => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* private mode */ } }
export const deleteDiary = () => { try { localStorage.removeItem(KEY) } catch { /* private mode */ } }

/** The vaccine a customer means when they enter "flu" or "tetanus" themselves. */
const LABEL: Record<GroupId, string> = { flu: 'Grippe', covid: 'Covid-19', rsv: 'RSV', zoster: 'Herpes zoster', pneumo: 'Pneumokokken-Konjugat', dtp: 'dTpa', tbe: 'FSME', mening: 'Meningokokken ACWY' }
export function doseOf(d: DiaryDose, i: number): Dose {
  const c = CHOICES.find(x => x.label === LABEL[d.group])!
  return { id: `diary${i}`, dates: [d.date], precision: 'day', antigens: c.antigens, label: c.label, reported: d.by === 'me' }
}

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
