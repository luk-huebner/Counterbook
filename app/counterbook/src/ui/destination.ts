/**
 * What healthytravel.ch lists for a destination: the site of the Swiss Expert Committee for Travel Medicine (EKRM),
 * where the vaccination plan sends travellers (passage travelEkrm). Read once per country on the date in the data
 * (tools/healthytravel.py); kept as facts only, in our own words, and the country's page is linked: the page wins.
 * The site's content may not be used commercially (healthytravel.ch, Impressum), so this table serves the prototype.
 */
import raw from '../data/generated/travel.json' with { type: 'json' }
import type { Antigen, Lang } from '../engine/index.ts'
import type { Iso } from '../engine/dates.ts'
import { strict } from '../data/products.ts'

/** The vaccinations healthytravel.ch names, in the order a pharmacist goes through them. */
export const VAX = ['yf', 'hepa', 'rabies', 'polio', 'typhoid', 'men', 'je', 'tbe', 'cholera', 'hepb', 'dengue', 'chik', 'flu', 'covid', 'dtp', 'mmr', 'vzv'] as const
export type Vax = (typeof VAX)[number]
/** The plan's basic vaccinations, which the site lists for every country "worldwide". */
export const BASIC: Vax[] = ['dtp', 'mmr', 'vzv']

/** The yellow fever vaccination: recommended for all travellers, for parts of the country, generally not, not at all; 'other': read the page. */
export type YfRec = 'all' | 'part' | 'generally' | 'no' | 'other'
/** Whose recommendation the page gives: the WHO's, or the Swiss committee's own where it differs. */
export type YfBy = 'who' | 'ekrm'
/** The country's entry rule: proof from everyone, for travel into some areas, only after a stay in (or transit through) a country with yellow fever, none; 'other': read the page. */
export type YfEntry = 'all' | 'area' | 'risk' | 'none' | 'other'
export type Malaria = 'high' | 'medium' | 'low' | 'minimal' | 'none'

export interface Destination {
  /** The country's page on healthytravel.ch: its id and its German title, which the link needs. */
  id: string
  title: string
  /** "Impfungen für alle Reisende", in the page's order. */
  all: Vax[]
  /** "Impfungen für gewisse Reisende": depends on the trip and the person. */
  some: Vax[]
  /** Listed for parts of the country only, not "landesweit": where exactly matters. */
  part: Vax[]
  /** age: from which age the proof is asked for, e.g. 9m or 1y. */
  yf?: { rec: YfRec; by: YfBy; entry: YfEntry; age?: string }
  /** The WHO's temporary polio recommendation under the IHR: a booster before leaving the country after a stay of more than 4 weeks. */
  polioIhr: boolean
  /** Other vaccinations the country has an entry rule about (the page says for whom). */
  entry: Vax[]
  malaria: Malaria[]
}

interface Raw { id: string; t: string; all: string[]; some: string[]; part: string[]; yf?: { rec: YfRec; by: YfBy; entry: YfEntry; age?: string }; polioIhr?: 1; entry?: string[]; malaria: Malaria[] }
const data = raw as unknown as { source: string; date: Iso; items: Record<string, Raw> }
const known = (x: string[]) => x.filter((v): v is Vax => (VAX as readonly string[]).includes(v))

/** The date the pages were read. */
export const TRAVEL_READ: Iso = data.date

export function destination(country?: string): Destination | undefined {
  const x = country ? data.items[country] : undefined
  if (!x) return
  return {
    id: x.id, title: x.t, all: known(x.all), some: known(x.some), part: known(x.part), malaria: x.malaria, polioIhr: !!x.polioIhr, entry: known(x.entry ?? []),
    ...(x.yf ? { yf: { ...x.yf } } : {}),
  }
}

/** The country's page in the reader's language (English is the site's root). */
export const pageOf = (d: Destination, lang: Lang) => `https://www.healthytravel.ch/${lang === 'en' ? '' : `${lang}/`}page?id=${d.id}&t=${encodeURIComponent(d.title)}`

/**
 * How a dose of each travel vaccination shows in a booklet: by antigen where the rules know it,
 * otherwise by the product's name (the reader keeps a brand's own name, e.g. Stamaril).
 */
const BY: Partial<Record<Vax, Antigen[]>> = {
  hepa: ['HAV'], hepb: ['HBV'], polio: ['IPV'], dtp: ['T'], mmr: ['M'], vzv: ['VZV'], men: ['MenACWY', 'MenPS'], flu: ['FLU', 'FLUhd'], covid: ['COV'], tbe: ['TBE'],
}
const NAMES: Partial<Record<Vax, string[]>> = {
  yf: ['Gelbfieber', 'Stamaril', 'Fièvre jaune', 'Yellow fever', 'YF-Vax'],
  rabies: ['Tollwut', 'Rabipur', 'Rabique', 'Verorab', 'Rage', 'Rabies'],
  typhoid: ['Typhus', 'Vivotif', 'Typhim', 'Typherix', 'Typhoïde', 'Typhoid'],
  cholera: ['Cholera', 'Choléra', 'Dukoral', 'Vaxchora'],
  je: ['Japanische Enzephalitis', 'Encéphalite japonaise', 'Japanese encephalitis', 'Ixiaro'],
  dengue: ['Dengue', 'Qdenga'],
  chik: ['Chikungunya', 'Ixchiq', 'Vimkunya'],
}
const STARTS = Object.fromEntries(Object.entries(NAMES).map(([k, v]) => [k, v.map(strict)])) as Partial<Record<Vax, string[]>>

/** One dose as any booklet or profile has it. */
export interface Had { label: string; antigens: Antigen[]; date?: Iso }
/** The doses of this vaccination, counted once per date; the last date. */
export function had(vax: Vax, list: Had[]): { count: number; last?: Iso } {
  const anti = BY[vax], names = STARTS[vax]
  const mine = list.filter(x => (anti ? x.antigens.some(a => anti.includes(a)) : !!names && names.some(n => strict(x.label).startsWith(n))))
  const dates = [...new Set(mine.map(x => x.date).filter((d): d is Iso => !!d))].sort()
  return { count: Math.max(dates.length, mine.length ? 1 : 0), ...(dates.length ? { last: dates.at(-1) } : {}) }
}
