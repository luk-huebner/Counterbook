/** Vaccine names that can appear in a booklet, and what is sold today. Names only: nothing here ranks products. */
import raw from './generated/products.json' with { type: 'json' }
import type { Antigen } from '../engine/types.ts'

export interface Product { name: string; antigens: Antigen[]; sold: boolean; supply: boolean; from: number; until: number | null }
export const PRODUCTS: Product[] = (raw.items as [string, Antigen[], number, number, number, number | null][]).map(([name, antigens, sold, supply, from, until]) => ({ name, antigens, sold: !!sold, supply: !!supply, from, until }))
export const PRODUCT_SOURCE = { url: raw.source, date: raw.date }

const D: Antigen[] = ['D', 'T'], DP: Antigen[] = ['D', 'T', 'P'], DPI: Antigen[] = ['D', 'T', 'P', 'IPV'], DI: Antigen[] = ['D', 'T', 'IPV']
const MMR: Antigen[] = ['M', 'Mu', 'R'], other: Antigen[] = ['other']

/** [label, antigens, further spellings]. The same spelling with different contents means: ask. */
const EXTRA: [string, Antigen[], ...string[]][] = [
  ['DiTePer + Polio', DPI, 'DiTePer Polio', 'DiTePerPolio', 'Di-Te-Per-Polio'], ['DiTePer', DP, 'Di-Te-Per', 'DiTeKe'], ['DiTe + Polio', DI, 'DiTe Polio'], ['DiTe', D, 'Di-Te', 'Di Te'],
  ['DTP-Polio', DPI, 'DTP + Polio', 'DTP-IPV', 'DTCoq-Polio', 'DTCoq + Polio', 'DTC-Polio', 'Diphtherie-Tetanus-Pertussis-Polio', 'Diphtherie-Tetanus-Pertussis-Poliomyelitis', 'Tetanus-Diphtherie-Pertussis-Polio', 'Diphtérie-Tétanos-Coqueluche-Polio', 'Diphtérie-Tétanos-Coqueluche-Poliomyélite', 'Difterite-Tetano-Pertosse-Polio', 'Diphtheria-Tetanus-Pertussis-Polio'],
  ['DTP', DP, 'DTCoq', 'DTC', 'DiTeCoq', 'Diphtherie-Tetanus-Pertussis', 'Tetanus-Diphtherie-Pertussis', 'Diphtherie-Tetanus-Keuchhusten', 'Diphtérie-Tétanos-Coqueluche', 'Tétanos-Diphtérie-Coqueluche', 'Difterite-Tetano-Pertosse', 'Diphtheria-Tetanus-Pertussis', 'Tetanus-Diphtheria-Pertussis'],
  ['DTPa-IPV-Hib-HBV', ['D', 'T', 'P', 'IPV', 'Hib', 'HBV'], 'DTPa-IPV+Hib+HBV', 'DTCa-IPV-Hib-HBV', 'Hexa'], ['DTPa-IPV-Hib', ['D', 'T', 'P', 'IPV', 'Hib'], 'DTPa-IPV+Hib', 'DTCa-IPV-Hib', 'Penta', 'Infanrix-IPV+Hib', 'Infanrix IPV Hib', 'Infanrix-IPV-Hib'],
  ['DTPa-IPV', DPI, 'DTCa-IPV', 'DTPa-Polio', 'DTPa IPV'], ['DTPa', DP, 'DTCa'], ['dTpa-IPV', DPI, 'dTpa-Polio', 'dTca-IPV', 'Repevax'], ['dTpa', DP, 'dTca', 'Covaxis', 'Triaxis'],
  ['dT-IPV', DI, 'Td-IPV', 'dT-Polio', 'Td-Polio'], ['dT', D, 'Td', 'D/T', 'T/d'], ['Tetanus', ['T'], 'Tétanos', 'Tetano', 'Starrkrampf', 'Te', 'TT', 'Rappel Tétanos'],
  ['Diphtherie-Tetanus', D, 'Diphtérie-Tétanos', 'Difterite-Tetano', 'Tetanus-Diphtherie', 'Tétanos-Diphtérie', 'Tetanus-Diphtheria'], ['Polio', ['IPV'], 'Poliomyelitis', 'Poliomyélite', 'Poliomielite', 'IPV', 'OPV', 'Kinderlähmung'], ['Pertussis', ['P'], 'Keuchhusten', 'Coqueluche', 'Pertosse'], ['Hib', ['Hib']],
  ['MMR', MMR, 'ROR', 'MPR', 'M-M-R', 'Masern-Mumps-Röteln', 'Rougeole-Oreillons-Rubéole', 'Morbillo-Parotite-Rosolia', 'Measles-Mumps-Rubella', 'MMR-Vax'], ['MMR + Varizellen', [...MMR, 'VZV'], 'MMRV', 'ROR-V', 'MMR-V'],
  ['Masern', ['M'], 'Rougeole', 'Morbillo'], ['Mumps', ['Mu'], 'Oreillons'], ['Röteln', ['R'], 'Rubéole', 'Rosolia'], ['Varizellen', ['VZV'], 'Varicelle', 'Windpocken'],
  ['FSME', ['TBE'], 'TBE', 'FSME-Immun', 'FSME Immun', 'Zecken', 'Zeckenimpfung', 'Encéphalite à tiques', 'MEVE', 'FSME/TBE'],
  ['Grippe', ['FLU'], 'Influenza', 'Grippeimpfung', 'Vaxigrip Tetra', 'Fluarix Tetra', 'Flucelvax Tetra', 'Fluad Tetra', 'Influvac Tetra'], ['Grippe Hochdosis', ['FLU', 'FLUhd'], 'Grippe haute dose', 'Influenza Hochdosis', 'Influenza-Hochdosis-Impfstoff', 'Hochdosis', 'Influenza haute dose', 'Influenza alta dose', 'Influenza high dose', 'High-Dose'],
  ['Covid-19', ['COV'], 'Covid', 'Covid-19 Booster', 'Covid Moderna', 'Covid Pfizer', 'Moderna', 'Covid Comirnaty', 'Covid Spikevax'], ['Comirnaty', ['COV'], 'Comirnaty Booster', 'Comirnaty KP.2', 'Comirnaty JN.1'], ['Spikevax', ['COV'], 'Spikevax JN.1', 'Spikevax Booster'], ['Vaxzevria', ['COV'], 'AstraZeneca'],
  ['Hepatitis B', ['HBV'], 'Hépatite B', 'Epatite B', 'HBV', 'Hep. B', 'Engerix', 'Engerix-B'], ['Hepatitis A', ['HAV'], 'Hépatite A', 'Epatite A', 'HAV', 'Hep. A', 'Havrix'], ['Hepatitis A+B', ['HAV', 'HBV'], 'Hépatite A+B', 'Hep. A+B', 'Twinrix'],
  ['HPV', ['HPV'], 'Papillomavirus'],
  ['Pneumokokken PPV23', ['PPV23'], 'Pneumocoques PPV23', 'PPV23', 'Pneumovax 23', 'Pneumovax'], ['Pneumokokken PCV13', ['PCV13'], 'PCV13', 'Prevenar 13', 'Prévenar 13'], ['Pneumokokken PCV15', ['PCV15'], 'PCV15'], ['Pneumokokken PCV20', ['PCV20'], 'PCV20', 'Prevenar 20', 'Prévenar 20'], ['Pneumokokken PCV21', ['PCV21'], 'PCV21', 'Capvaxive'], ['Synflorix', ['PCV10'], 'PCV10'],
  ['Pneumokokken-Konjugat', ['PCV'], 'Prevenar', 'Prévenar', 'PCV', 'Pneumokokken', 'Pneumocoques', 'Pneumo'], ['Pneumokokken PPV23', ['PPV23'], 'Pneumokokken', 'Pneumocoques', 'Pneumo'],
  ['Meningokokken ACWY', ['MenACWY'], 'Méningocoques ACWY', 'MenACWY', 'Men ACWY', 'ACWY', 'Nimenrix', 'Meningokokken', 'Méningocoques'], ['Meningokokken B', ['MenB'], 'Méningocoques B', 'MenB', 'Men B', 'Trumenba', 'Meningokokken', 'Méningocoques'], ['Meningokokken C', ['MenC'], 'Méningocoques C', 'MenC', 'Men C', 'Meningokokken', 'Méningocoques'],
  ['RSV', ['RSV'], 'VRS'], ['Herpes zoster', ['ZOS'], 'Gürtelrose', 'Zona', 'Herpès zoster', 'Zoster'], ['Herpes zoster (lebend)', ['ZOSlive'], 'Zostavax'],
  ['Tollwut', other, 'Rage', 'Rabies', 'Rabbia'], ['Gelbfieber', other, 'Fièvre jaune', 'Yellow fever'], ['Typhus', other, 'Typhoïde', 'Typhim Vi', 'Typhoid'], ['Cholera', other, 'Choléra', 'Dukoral'], ['Japanische Enzephalitis', other, 'Encéphalite japonaise'],
  ['Tuberkulose (BCG)', other, 'BCG', 'Tuberculose'], ['Pocken', other, 'Variole', 'Pockenimpfung'], ['Dengue', other, 'Qdenga'], ['Chikungunya', other, 'Ixchiq'], ['Mpox', other, 'Jynneos', 'Imvanex'], ['Rotavirus', other, 'Rotarix'],
]

/** Apple Vision writes some Latin handwriting with Cyrillic letters that look the same ("Нахіgrр" for Vaxigrip). */
const CYR: Record<string, string> = { а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ш: 'w', и: 'u', э: '3', ж: 'x', і: 'i', ї: 'i', ј: 'j', ѕ: 's', д: 'g', п: 'n', г: 'r', ь: 'b', з: '3' }
/** Lower case, no accents, no punctuation; "rn" and "m" look the same in handwriting. */
export const plain = (s: string) => [...s.toLowerCase()].map(c => CYR[c] ?? c).join('').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '').replace(/rn/g, 'm')

/** The same without the rn/m trick, to see whether the writing is spelled exactly like this. */
export const strict = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')

export interface VaccineName { label: string; antigens: Antigen[]; key: string; text: string; brand: boolean }
const stem = (n: string) => n.replace(/\(.*?\)/g, '').replace(/\s+(\d|Kinder|Erwachsene|Junior|Omicron|bivalent|Injekt|CC|Children|Adults|liquid|junior|plus|pediatric).*$/i, '').trim()
const names: VaccineName[] = [], seen = new Set<string>()
const add = (label: string, antigens: Antigen[], spelling: string, brand: boolean) => {
  const key = plain(spelling), id = `${key}|${antigens.join()}`
  if (key.length > 1 && !seen.has(id)) { seen.add(id); names.push({ label, antigens, key, text: strict(spelling), brand }) }
}
// A brand keeps its own name; other spellings are shown under the common label.
const BRAND = /infanrix|repevax|covaxis|triaxis|vaxigrip|fluarix|flucelvax|comirnaty|spikevax|vaxzevria|engerix|havrix|twinrix|pneumovax|pr[eé]venar|capvaxive|synflorix|nimenrix|trumenba|typhim|dukoral|zostavax|qdenga|ixchiq|jynneos|imvanex|rotarix|fsme.immun/i
for (const [label, antigens, ...more] of EXTRA) for (const s of [label, ...more]) add(BRAND.test(s) && !/^covid/i.test(s) ? s : label, antigens, s, BRAND.test(s))
for (const p of PRODUCTS) add(p.name, p.antigens, p.name, true)
for (const p of PRODUCTS) if (stem(p.name) !== p.name && !names.some(n => n.key === plain(stem(p.name)))) add(stem(p.name), p.antigens, stem(p.name), true)
export const NAMES = names

/** What a pharmacist can choose by hand, in booklet order. */
export const CHOICES: { label: string; antigens: Antigen[] }[] = ['dT', 'dTpa', 'dTpa-IPV', 'dT-IPV', 'DTPa', 'DTPa-IPV', 'DTPa-IPV-Hib', 'DTPa-IPV-Hib-HBV', 'DiTePer + Polio', 'DiTePer', 'DiTe', 'Tetanus', 'Polio', 'MMR', 'MMR + Varizellen', 'Varizellen', 'FSME', 'Grippe', 'Grippe Hochdosis', 'Covid-19', 'Hepatitis B', 'Hepatitis A', 'Hepatitis A+B', 'HPV',
  'Pneumokokken PCV13', 'Pneumokokken PCV15', 'Pneumokokken PCV20', 'Pneumokokken PCV21', 'Pneumokokken PPV23', 'Pneumokokken-Konjugat', 'Meningokokken ACWY', 'Meningokokken B', 'Meningokokken C', 'RSV', 'Herpes zoster', 'Herpes zoster (lebend)', 'Tollwut', 'Gelbfieber', 'Typhus', 'Cholera', 'Tuberkulose (BCG)']
  .map(label => ({ label, antigens: EXTRA.find(e => e[0] === label)![1] }))

/** Products sold today that fit what the sources ask for. Alphabetical, so that no maker comes first on purpose. */
const combi = (a: Antigen[]) => a.includes('D') && a.includes('T') && !a.includes('Hib')
const WANT: Record<string, (a: Antigen[], p: Product) => boolean> = {
  flu: a => a.includes('FLU') && !a.includes('FLUhd'), 'flu-high': a => a.includes('FLUhd'), covid: a => a.includes('COV'), rsv: a => a.includes('RSV'), 'rsv-pregnancy': (_, p) => p.name === 'Abrysvo',
  zoster: a => a.includes('ZOS'), tbe: a => a.includes('TBE'), mening: a => a.includes('MenACWY') || a.includes('MenB'),
  pneumo: a => a.includes('PCV20') || a.includes('PCV21'), 'pneumo-adult': a => a.includes('PCV20') || a.includes('PCV21'), 'pneumo-21': a => a.includes('PCV21'), 'pneumo-teen': a => a.includes('PCV15') || a.includes('PCV20'),
  dtp: combi, dtpa: a => combi(a) && a.includes('P'), 'dtpa-only': a => combi(a) && a.includes('P') && !a.includes('IPV'), 'dtpa-ipv': a => combi(a) && a.includes('P') && a.includes('IPV'), 'dtp-ipv': a => combi(a) && a.includes('IPV') && !a.includes('P'),
  mmr: a => a.includes('M') && a.includes('R') && !a.includes('VZV'), hpv: a => a.includes('HPV'), hepb: a => a.includes('HBV') && !a.includes('D'), varicella: a => a.length === 1 && a[0] === 'VZV',
}
export function productsFor(want: string[], age: number): Product[] {
  return PRODUCTS.filter(p => p.sold && want.some(w => WANT[w]?.(p.antigens, p)) && p.from <= age && (p.until === null || age < p.until)).sort((a, b) => a.name.localeCompare(b.name))
}
