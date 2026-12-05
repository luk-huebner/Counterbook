/** What the customer answered in the check, for the pharmacy. No name and no date of birth: the age in years is enough. It travels inside the link. */
import { CANTONS, FACTS, GROUPS, LANGS, type Canton, type Dose, type Facts, type GroupId, type Lang, type Person } from '../engine/index.ts'
import { addDays, addYears, type Iso } from '../engine/dates.ts'
import { unzip, zip } from './hand.ts'

export interface Intake { lang: Lang; age: number; sex?: 'f' | 'm'; canton: Canton; facts: Facts; want: GroupId[] }

/** An age alone becomes a birthday half a year ago, as at the counter. */
export const birthFor = (age: number, visit: Iso): Iso => addDays(addYears(visit, -age), -182)

/** The person as the rule engine sees it. Without a booklet, a missing dose is only what the customer remembers. */
export const personFor = (i: { age: number; sex?: 'f' | 'm'; canton: Canton; facts: Facts }, visit: Iso, doses: Dose[] = []): Person =>
  ({ birth: birthFor(i.age, visit), sex: i.sex, residence: i.canton, pharmacy: i.canton, visit, facts: i.facts, doses, record: 'none', missing: [] })

export const packIntake = (i: Intake) => zip([1, LANGS.indexOf(i.lang), i.age, i.sex === 'f' ? 1 : i.sex === 'm' ? 2 : 0, CANTONS.indexOf(i.canton),
  Object.entries(i.facts).flatMap(([id, v]) => (v ? [[FACTS.findIndex(f => f.id === id), v]] : [])), i.want.map(g => GROUPS.indexOf(g))])

/** Returns nothing when the link is damaged; every value is checked before it is used. */
export async function unpackIntake(code: string): Promise<Intake | undefined> {
  try {
    const d = await unzip(code) as unknown[]
    const age = Number(d[2]), canton = CANTONS[d[4] as number]
    if (d[0] !== 1 || !Number.isInteger(age) || age < 0 || age > 115 || !canton) return
    const facts: Facts = {}
    for (const [n, v] of d[5] as [number, string][]) { const f = FACTS[n]; if (f && typeof v === 'string' && (v === 'no' || v === 'unknown' || f.options.some(o => o.id === v))) facts[f.id] = v }
    return { lang: LANGS[d[1] as number] ?? 'de', age, sex: d[3] === 1 ? 'f' : d[3] === 2 ? 'm' : undefined, canton, facts, want: (d[6] as number[]).map(n => GROUPS[n]).filter(Boolean) }
  } catch { return }
}
