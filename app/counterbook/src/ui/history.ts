/**
 * The whole vaccination history from every booklet photo, the phone and what was typed in: per disease, oldest first.
 * Counting only, no rule: a dose entered twice counts once, with the same window the rules use.
 */
import { daysBetween, type Iso } from '../engine/dates.ts'
import type { Antigen, Dose } from '../engine/index.ts'
import { closeDays } from '../engine/groups.ts'
import { PRODUCTS, strict } from '../data/products.ts'
import { needsReview, type Photo, type Row } from './state.ts'

export const DISEASES = ['T', 'D', 'P', 'IPV', 'Hib', 'HBV', 'HAV', 'M', 'Mu', 'R', 'VZV', 'ZOS', 'TBE', 'FLU', 'COV', 'PCV', 'Men', 'MenB', 'RSV', 'HPV', 'other'] as const
export type Disease = (typeof DISEASES)[number]
const OF: Record<Antigen, Disease> = {
  D: 'D', T: 'T', P: 'P', IPV: 'IPV', Hib: 'Hib', HBV: 'HBV', HAV: 'HAV', M: 'M', Mu: 'Mu', R: 'R', VZV: 'VZV', ZOS: 'ZOS', ZOSlive: 'ZOS', TBE: 'TBE',
  FLU: 'FLU', FLUhd: 'FLU', COV: 'COV', PCV: 'PCV', PCV7: 'PCV', PCV10: 'PCV', PCV13: 'PCV', PCV15: 'PCV', PCV20: 'PCV', PCV21: 'PCV', PPV23: 'PCV',
  MenACWY: 'Men', MenPS: 'Men', MenC: 'Men', MenB: 'MenB', RSV: 'RSV', HPV: 'HPV', other: 'other',
}
export const diseasesOf = (a: Antigen[]): Disease[] => DISEASES.filter(d => a.some(x => OF[x] === d))
/** Every antigen the rules know, for checking what arrives in a code. */
export const KNOWN_ANTIGENS = Object.keys(OF) as Antigen[]

/** Where an entry comes from: a booklet photo (numbered as on the strip), the customer's phone, or typed in at the counter. */
/** On the phone: put there by a pharmacy's code (pharmacy), or with a photo of the confirmation (proof). */
export type From = { photo: number } | { phone: true; photo?: number; pharmacy?: true; proof?: true } | { hand: true }
export interface Entry {
  id: string; dose: Dose; from: From
  /** Confirmed against the record at this consultation. */
  verified: boolean
  /** The reading is not sure yet. */
  unsure: boolean
  /** Not counted: the pharmacist took it out, or it lies before birth or after the visit. */
  out: boolean
  /** A product that is no longer sold, as the catalogue says. */
  old: boolean
}
export interface Shot { entry: Entry; date: Iso; exact: boolean; twin?: Entry }
export interface Line { disease: Disease; shots: Shot[]; count: number; last?: Iso }

const known = new Map(PRODUCTS.map(p => [strict(p.name), p]))
export const productOf = (label: string) => known.get(strict(label))

export function entriesOf(rows: Row[], photos: Photo[], ignored: string[] = []): Entry[] {
  return rows.map(r => {
    const n = photos.findIndex(p => r.id.startsWith(`photo${p.id}t`)), d = r.dose
    const from: From = n >= 0 ? { photo: n + 1 } : d.from === 'phone' ? { phone: true, ...(d.photo ? { photo: d.photo } : {}), ...(d.byPharmacy ? { pharmacy: true as const } : {}), ...(d.proof ? { proof: true as const } : {}) } : { hand: true }
    return { id: r.id, dose: d, from, verified: r.state === 'confirmed' && !needsReview(r) && !d.reported && !d.excluded && !ignored.includes(r.id), unsure: needsReview(r), out: !!d.excluded || ignored.includes(r.id), old: productOf(d.label)?.sold === false }
  })
}

/** One line per disease with at least one dated entry. A later entry close to a counted one is its twin and does not count again. */
export function linesOf(entries: Entry[]): Line[] {
  const lines: Line[] = []
  for (const disease of DISEASES) {
    const mine = entries.filter(e => e.dose.dates.length && e.dose.precision !== 'range' && diseasesOf(e.dose.antigens).includes(disease))
      .sort((a, b) => (a.dose.dates[0] < b.dose.dates[0] ? -1 : a.dose.dates[0] > b.dose.dates[0] ? 1 : 0))
    if (!mine.length) continue
    const shots: Shot[] = [], counted: Shot[] = []
    for (const e of mine) {
      const exact = e.dose.precision === 'day', date = e.dose.dates[0], prev = counted.at(-1)
      const antigen = e.dose.antigens.find(a => OF[a] === disease)!
      const twin = !e.out && prev && exact && prev.exact && daysBetween(prev.date, date) < closeDays(antigen) ? prev.entry : undefined
      const shot: Shot = { entry: e, date, exact, ...(twin ? { twin } : {}) }
      shots.push(shot)
      if (!e.out && !twin) counted.push(shot)
    }
    lines.push({ disease, shots, count: counted.length, last: counted.at(-1)?.date })
  }
  return lines
}
