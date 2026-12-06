/**
 * A planned trip abroad, as the pharmacy asks about it: the country is not enough, where exactly in it matters too.
 * The recommendations per destination are not in the vaccination plan; it refers to healthytravel.ch (EKRM).
 * Here only what the plan itself says about travellers, quoted, next to what the person said about the trip.
 */
import { daysBetween, type Iso } from '../engine/dates.ts'
import type { Lang } from '../engine/index.ts'
import type { PassageId } from '../data/passages.ts'
import type { Disease } from './history.ts'

/** short: under a week; weeks: one to four weeks; long: more than a month (the plan's line for meningococci). */
export const LENGTHS = ['short', 'weeks', 'long'] as const
export type TripLength = (typeof LENGTHS)[number]
/** rural: outside cities, nature; people: close contact with the population; animals: contact with animals; care: little access to medical care. */
export const KINDS = ['rural', 'people', 'animals', 'care'] as const
export type TripKind = (typeof KINDS)[number]
export interface Trip { country?: string; where?: string; leave?: Iso; length?: TripLength; kinds: TripKind[] }

export const HEALTHYTRAVEL = 'https://www.healthytravel.ch'

// ISO 3166 countries and territories, without Switzerland and the uninhabited ones; named by the browser in each language
const CODES = ('AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CI CK CL CM CN CO CR CU CV CW CX CY CZ '
  + 'DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP '
  + 'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ '
  + 'OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ '
  + 'UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ')
export const isCountry = (x: unknown): x is string => typeof x === 'string' && CODES.includes(x)

const names = new Map<Lang, Intl.DisplayNames>()
export const countryName = (code: string, lang: Lang) => {
  if (!names.has(lang)) names.set(lang, new Intl.DisplayNames([lang], { type: 'region' }))
  return names.get(lang)!.of(code) ?? code
}
/** All countries, by name in this language. */
export const countries = (lang: Lang) => CODES.map(code => ({ code, name: countryName(code, lang) })).sort((a, b) => a.name.localeCompare(b.name, lang))

const plain = (s: string) => ` ${s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
/** A country named in what the pharmacist typed ("Reise nach Ghana", "voyage au Sénégal"), in any of the three languages. */
export function countryIn(text: string): string | undefined {
  const said = plain(text)
  let best: { code: string; n: number } | undefined
  // the longest name wins: "Guinea-Bissau" is not "Guinea"
  for (const lang of ['de', 'fr', 'en'] as const) for (const code of CODES) {
    const name = plain(countryName(code, lang))
    if (name.length > 5 && said.includes(name) && name.length > (best?.n ?? 0)) best = { code, n: name.length }
  }
  return best?.code
}

/** Days until departure; undefined without a date or when it lies in the past. */
export const daysLeft = (t: Trip, today: Iso) => (t.leave && t.leave >= today ? daysBetween(today, t.leave) : undefined)

/**
 * What the vaccination plan says about travellers, vaccine by vaccine. `fits` names what the person said that the
 * quoted sentence itself speaks of; whether the destination counts is for healthytravel.ch to say.
 */
export interface Point { id: 'hepa' | 'hepb' | 'mening' | 'polio' | 'dt' | 'rabies'; disease?: Disease; passages: PassageId[]; fits: (t: Trip) => (TripKind | TripLength)[] }
export const POINTS: Point[] = [
  { id: 'hepa', disease: 'HAV', passages: ['travelHepA'], fits: () => [] },
  { id: 'hepb', disease: 'HBV', passages: ['travelHepB'], fits: t => [...(t.kinds.includes('people') ? ['people' as const] : []), ...(t.length === 'long' ? ['long' as const] : [])] },
  { id: 'mening', disease: 'Men', passages: ['travelMen', 'travelMenB'], fits: t => (t.length === 'long' ? ['long'] : []) },
  { id: 'polio', disease: 'IPV', passages: ['travelPolio'], fits: () => [] },
  { id: 'dt', disease: 'T', passages: ['travelDt'], fits: t => (t.kinds.includes('care') ? ['care'] : []) },
  { id: 'rabies', passages: ['travelRabies'], fits: t => (t.kinds.includes('animals') ? ['animals'] : []) },
]
/** Who pays: travel is not a reason the basic insurance covers. */
export const TRAVEL_PAY: PassageId[] = ['noWorkTravel', 'menPayTravel']

/** The trip in the customer's code: country, where exactly, departure, length, kinds. */
export const packTrip = (t: Trip) => [t.country ?? '', (t.where ?? '').slice(0, 120), t.leave ?? '', t.length ? LENGTHS.indexOf(t.length) : -1, KINDS.filter(k => t.kinds.includes(k)).map(k => KINDS.indexOf(k))]
export function unpackTrip(x: unknown, dayOk: (s: unknown) => s is Iso): Trip | undefined {
  if (!Array.isArray(x)) return
  const [country, where, leave, length, kinds] = x
  const trip: Trip = {
    ...(isCountry(country) ? { country } : {}), ...(typeof where === 'string' && where.trim() ? { where: where.slice(0, 120) } : {}),
    ...(dayOk(leave) ? { leave } : {}), ...(LENGTHS[length as number] ? { length: LENGTHS[length as number] } : {}),
    kinds: Array.isArray(kinds) ? KINDS.filter((_, i) => kinds.includes(i)) : [],
  }
  return trip.country || trip.where || trip.leave ? trip : undefined
}
