/** What the customer's phone tells the pharmacy. No date of birth: the age in years is enough. A name only when the person typed one. It travels inside the link. */
import { CANTONS, FACTS, GROUPS, LANGS, type Antigen, type Canton, type Dose, type Facts, type GroupId, type Lang, type Person } from '../engine/index.ts'
import { addDays, addYears, parts, validDate, type Iso } from '../engine/dates.ts'
import { unzip, zip } from './hand.ts'
import { cleanName, type BookEntry, type CodeDose } from './diary.ts'
import { KNOWN_ANTIGENS } from './history.ts'
import { packTrip, unpackTrip, type Trip } from './trip.ts'

/** doses: what the customer's phone holds, only when the code comes from a phone that has some; proof: with a photo of the confirmation there. */
/** book: what the phone read from photos of the booklet, photo numbered as the person will show it. */
/** firstName, name: as the person typed them in the profile, if at all. */
export interface Intake { firstName?: string; name?: string; lang: Lang; age: number; sex?: 'f' | 'm'; canton: Canton; facts: Facts; want: GroupId[]; doses?: CodeDose[]; book?: BookEntry[]; trip?: Trip }
const PRECISION = ['day', 'month', 'year'] as const

/** An age alone becomes a birthday half a year ago, as at the counter. */
export const birthFor = (age: number, visit: Iso): Iso => addDays(addYears(visit, -age), -182)

/** The person as the rule engine sees it. Without a booklet, a missing dose is only what the customer remembers. */
export const personFor = (i: { age: number; sex?: 'f' | 'm'; canton: Canton; facts: Facts }, visit: Iso, doses: Dose[] = []): Person =>
  ({ birth: birthFor(i.age, visit), sex: i.sex, residence: i.canton, pharmacy: i.canton, visit, facts: i.facts, doses, record: 'none', missing: [] })

// The doses, the booklet entries, the trip and the name come last and only when there are some, so that a code without them reads as before.
export function packIntake(i: Intake) {
  const names = [cleanName(i.firstName) ?? '', cleanName(i.name) ?? '']
  const more = [
    (i.doses ?? []).map(x => [GROUPS.indexOf(x.group), x.date, x.by === 'pharmacy' ? 1 : 0, x.booster ? 1 : 0, ...(x.proof ? [1] : [])]),
    (i.book ?? []).slice(0, 80).map(x => [x.label.slice(0, 40), x.antigens.join('.'), x.date ?? '', PRECISION.indexOf(x.precision), x.unsure ? 1 : 0, x.photo]),
    i.trip ? packTrip(i.trip) : [],
    names.some(Boolean) ? names : [],
  ]
  while (more.length && !more.at(-1)!.length) more.pop()
  return zip([1, LANGS.indexOf(i.lang), i.age, i.sex === 'f' ? 1 : i.sex === 'm' ? 2 : 0, CANTONS.indexOf(i.canton),
    Object.entries(i.facts).flatMap(([id, v]) => (v ? [[FACTS.findIndex(f => f.id === id), v]] : [])), i.want.map(g => GROUPS.indexOf(g)), ...more])
}

const dayOk = (x: unknown): x is Iso => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && (([y, m, d]) => y >= 1900 && validDate(y, m, d))(parts(x))
const dosesIn = (x: unknown): CodeDose[] | undefined => {
  if (!Array.isArray(x)) return
  const out = x.slice(0, 80).flatMap(e => {
    if (!Array.isArray(e)) return []
    const group = GROUPS[e[0] as number]
    return group && dayOk(e[1]) ? [{ group, date: e[1], by: e[2] === 1 ? 'pharmacy' as const : 'me' as const, ...(e[3] === 1 ? { booster: true } : {}), ...(e[4] === 1 ? { proof: true } : {}) }] : []
  })
  return out.length ? out : undefined
}

const bookIn = (x: unknown): BookEntry[] | undefined => {
  if (!Array.isArray(x)) return
  const out = x.slice(0, 80).flatMap((e): BookEntry[] => {
    if (!Array.isArray(e) || typeof e[0] !== 'string' || typeof e[1] !== 'string') return []
    const precision = PRECISION[e[3] as number], photo = Number(e[5])
    if (!precision || !Number.isInteger(photo) || photo < 0 || photo > 99) return []
    const antigens = e[1].split('.').filter((a): a is Antigen => KNOWN_ANTIGENS.includes(a as Antigen))
    return [{ label: e[0].slice(0, 40), antigens, ...(dayOk(e[2]) ? { date: e[2] } : {}), precision, ...(e[4] === 1 ? { unsure: true } : {}), photo }]
  })
  return out.length ? out : undefined
}

/** Returns nothing when the link is damaged; every value is checked before it is used. */
export async function unpackIntake(code: string): Promise<Intake | undefined> {
  try {
    const d = await unzip(code) as unknown[]
    const age = Number(d[2]), canton = CANTONS[d[4] as number]
    if (d[0] !== 1 || !Number.isInteger(age) || age < 0 || age > 115 || !canton) return
    const facts: Facts = {}
    for (const [n, v] of d[5] as [number, string][]) { const f = FACTS[n]; if (f && typeof v === 'string' && (v === 'no' || v === 'unknown' || f.options.some(o => o.id === v))) facts[f.id] = v }
    const doses = dosesIn(d[7]), book = bookIn(d[8]), trip = unpackTrip(d[9], dayOk)
    const names = Array.isArray(d[10]) ? d[10] : [], firstName = cleanName(names[0]), name = cleanName(names[1])
    return { lang: LANGS[d[1] as number] ?? 'de', age, sex: d[3] === 1 ? 'f' : d[3] === 2 ? 'm' : undefined, canton, facts, want: (d[6] as number[]).map(n => GROUPS[n]).filter(Boolean), ...(doses ? { doses } : {}), ...(book ? { book } : {}), ...(trip ? { trip } : {}), ...(firstName ? { firstName } : {}), ...(name ? { name } : {}) }
  } catch { return }
}
