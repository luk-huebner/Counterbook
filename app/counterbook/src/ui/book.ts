/** What the profile keeps from a photo of the person's booklet. */
import { parseBooklet, type RawPage } from '../reader/parse.ts'
import { TODAY } from './state.ts'
import type { BookEntry } from './diary.ts'

/**
 * The vaccinations the reader finds on one photo, as the profile keeps them: the vaccination only, never the person.
 * Whatever the reader was not sure about is marked, so that the pharmacy looks at it first.
 */
export function entriesFrom(raw: RawPage, photo: number): BookEntry[] {
  return parseBooklet([raw], TODAY).entries.map(e => {
    // a date that could not be read is left out rather than guessed
    const d = e.dose, dated = d.dates.length > 0 && d.precision !== 'range' && e.dateLevel !== 'unclear'
    const unsure = e.dateLevel !== 'sure' || e.nameLevel !== 'sure' || !dated || !d.antigens.length
    return { label: d.label, antigens: d.antigens, ...(dated ? { date: d.dates[0] } : {}), precision: d.precision === 'range' ? 'year' : d.precision, ...(unsure ? { unsure: true } : {}), photo }
  })
}
/** Oldest first, entries without a date last. */
export const byDate = (a: BookEntry, b: BookEntry) => (!a.date ? 1 : !b.date ? -1 : a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
