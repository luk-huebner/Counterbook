/** From raw readings to booklet entries. Says how sure it is; never fills a gap with a guess. */
import places from '../data/generated/places.json' with { type: 'json' }
import { CHOICES, NAMES, plain, strict, type VaccineName } from '../data/products.ts'
import { addDays, daysBetween, daysIn, iso, max, min, parts, type Iso } from '../engine/dates.ts'
import { CANTONS, SECTIONS, type Antigen, type Canton, type Dose, type Section } from '../engine/types.ts'
import { dateLike, dateLine, dateOptions, forgetDates, inOrder, standaloneYear, unfinishedDate, usesSlashes, type DateOption } from './dates.ts'
import { gridDate, gridTable } from './grid.ts'

// ---- what the reader program returns
export interface Look { s: string; c: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface RawRow { date: Look[]; vaccine: Look[]; notes: string[]; sharp: number; dateBox: Box; vaccineBox: Box; rowBox: Box
  /** only for dates outside a table: what stands to their left (`vaccine` is what stands to their right) */ left?: Look[]; leftBox?: Box; leftRowBox?: Box; /** on the same line, farther away */ farLeft?: Look[]; farRight?: Look[] }
export interface RawPage {
  width: number; height: number; /** clockwise turn in degrees that made the photo upright and level */ angle: number; /** 0.6 and more in good photos; below `SOFT` entries go missing */ crisp: number; ms: number; passes: number
  tables: { title: string; /** dates without a table whose headings are known */ loose?: boolean; /** rebuilt from the lines of a BAG form (see grid.ts) */ grid?: boolean; pitch: number; x: number; y: number; rows: RawRow[] }[]
  person: Partial<Record<'name' | 'firstName' | 'birth' | 'sex' | 'address' | 'address2' | 'allergies' | 'remarks', { readings: Look[]; box: Box }>>
  lines: { s: string; c: number; x: number; y: number; w: number; h: number }[]
  error?: string
}

/** sure = nobody needs to look; check = please compare; unclear = cannot be read. */
export type Level = 'sure' | 'check' | 'unclear'
export interface Entry {
  id: string
  page: number
  section: Section
  dose: Dose
  dateLevel: Level
  nameLevel: Level
  /** Other things that may have been meant, for one-tap corrections. */
  dateOptions: { iso: Iso; precision: 'day' | 'month' | 'year' }[]
  nameOptions: { label: string; antigens: Antigen[] }[]
  rawDates: string[]
  rawVaccine: string
  notes: string[]
  lot?: string
  exp?: Iso
  copied?: boolean
  box: { row: Box; date: Box; vaccine: Box }
}
export interface PersonRead {
  name: string; firstName: string; /** sure only if the recogniser read both names several times where the labels put them */ nameLevel: Level
  birth: Iso[]; birthLevel: Level; sex?: 'f' | 'm'; residence?: Canton; place?: string; placeLevel: Level; address?: string; allergies?: string; remarks?: string
  /** where each field was read, for the pharmacist to compare (keys of RawPage['person']) */ boxes: Partial<Record<string, { page: number; box: Box }>>
  /** a second person's booklet in the same photo, such as a parent's beside the child's. Its birth date is no choice for this person's
   *  dates: which entries belong to whom, only the pharmacist can tell. */ other?: { birth?: Iso }
}
export interface Reading { person?: PersonRead; entries: Entry[]; sections: Section[]; blurred: number[]; empty: number[]; /** photos laid out in an unknown way: entries without a date may be missing */ loose: number[] }

// ---- vaccine names ------------------------------------------------------------------------------
const LOOK: Record<string, number> = {}
for (const p of 'ao ae oe eo il ie li lt nr nu uv rv ce tl tz tj ij do gq hk b6 o0 l1 i1 s5 z2 vy yg pr ca vw uw dc ft fl bh er'.split(' ')) { LOOK[p] = 0.4; LOOK[p[1] + p[0]] = 0.4 }
const near = (a: string, b: string) => (a === b ? 0 : LOOK[a + b] ?? 1)

/** Edit distance of `name` to the best matching part of `text` (or to the whole text). */
function distance(text: string, name: string, whole: boolean): number {
  let row = Array.from({ length: text.length + 1 }, (_, i) => (whole ? i * 0.8 : 0))
  for (const c of name) {
    const out = [row[0] + 0.8]
    for (let i = 1; i <= text.length; i++) out.push(Math.min(row[i - 1] + near(text[i - 1], c), row[i] + 0.8, out[i - 1] + 0.8))
    row = out
  }
  return whole ? row[text.length] : Math.min(...row)
}

const JUNK = /\b(lot|ch|charge|batch|exp|verw|verfall)\b[.:]?\s*[a-z0-9.\-/ ]*|\b\d{6,}\b|\b\d\s?x\b|0[,.]5\s*ml|\((recop\w+|reise|voyage|copi\w+|kopi\w+)\)/gi
const cleaned = (s: string) => [...new Set(s.split(' ¦ ').map(x => x.replace(JUNK, ' ').replace(/[®°™©]/g, ' ').trim()).filter(x => /[a-zа-я]{2}/i.test(x)))]

const FIT: Record<Section, Antigen[]> = { dtp: ['D', 'T', 'P', 'IPV', 'Hib', 'HBV'], mmr: ['M', 'Mu', 'R', 'VZV'], tbe: ['TBE'], flu: ['FLU', 'FLUhd', 'COV'], other: [] }
export interface NameOption { name: VaccineName; score: number; exact: boolean }

const knownNames = new Map<string, NameOption[]>()
/** Cached: correcting a birth date or adding a page must not cost the pharmacist time. */
export function nameOptions(readings: string[], section: Section): NameOption[] {
  const key = section + '|' + readings.join('|')
  let r = knownNames.get(key)
  if (!r) { if (knownNames.size > 500) knownNames.clear(); knownNames.set(key, r = rankNames(readings, section)) }
  return r
}
export const forgetReadings = () => { knownNames.clear(); forgetDates() }
function rankNames(readings: string[], section: Section): NameOption[] {
  const unique = new Map<string, { lines: string[]; words: string[]; n: number; top: number }>()
  for (const l of readings.map(cleaned).filter(x => x.length)) {
    const k = l.join('|'), u = unique.get(k)
    if (u) u.n++
    else unique.set(k, { lines: l.map(plain), words: l.flatMap(x => x.split(/[\s/+,;()]+/)).map(plain).filter(Boolean), n: 1, top: 0 })
  }
  const looks = [...unique.values()]
  const table = NAMES.map(name => {
    const len = name.key.length
    return looks.map(u => {
      let best = 0
      for (const l of u.lines) {
        // letters of the line that the name does not explain count against it, but only so far
        if (len >= 6 && l.length >= len - 2) best = Math.max(best, 1 - distance(l, name.key, false) / len - Math.min(0.25, Math.max(0, l.length - len) * 0.2 / len))
        best = Math.max(best, 1 - distance(l, name.key, true) / Math.max(len, l.length) - (l === name.key ? 0 : 0.02))
      }
      if (len <= 6 && u.words.length > 1) for (const w of u.words) if (w.length >= 2) best = Math.max(best, 1 - distance(w, name.key, true) / Math.max(len, w.length) - 0.08)
      if (best > u.top) u.top = best
      return best
    })
  })
  // a look in which nothing at all resembles a vaccine name says nothing
  const use = looks.map(u => (u.top >= 0.5 ? u.n : 0)), n = use.reduce((a, b) => a + b, 0)
  if (!n) return []
  const out: NameOption[] = []
  NAMES.forEach((name, i) => {
    const mean = table[i].reduce((s, x, j) => s + x * use[j], 0) / n
    const fits = !FIT[section].length || name.antigens.some(a => FIT[section].includes(a))
    // three or four handwritten letters are "MMR" or "dT", not a brand that happens to be as short
    const score = mean + Math.min(name.key.length, 14) * 0.004 + (name.brand && name.key.length > 4 ? 0.05 : 0) - (fits ? 0 : 0.2)
    if (score > 0.45) out.push({ name, score, exact: mean > 0.985 })
  })
  return out.sort((a, b) => b.score - a.score).slice(0, 40)
}

/** Names that could have been meant instead: not part of the winner, and about as close to the handwriting. */
function rivalsOf(names: NameOption[]): NameOption[] {
  const top = names[0], out: NameOption[] = []
  // "Méningocoques" inside an exactly printed "Méningocoques B" is no second opinion
  const covered = names.filter(n => n.exact && same(n.name.antigens, top.name.antigens)).map(n => n.name.key)
  for (const n of names) {
    if (n === top || same(n.name.antigens, top.name.antigens) || out.some(r => same(r.name.antigens, n.name.antigens))) continue
    // two or three handwritten letters ("Td", "Te", "TT") are easily confused
    if (n.score < top.score - (top.name.key.length < 4 && n.name.key.length < 4 ? 0.3 : 0.12) || (top.exact && !n.exact)) continue
    if ([top.name.key, ...covered].some(k => k.includes(n.name.key) && k !== n.name.key)) continue
    out.push(n)
  }
  return out
}
/** What an illegible name on this page may have been; the engine tries them all. */
const UNKNOWN: Record<Section, string[]> = {
  dtp: ['dT', 'dTpa', 'dT-IPV', 'dTpa-IPV', 'Tetanus', 'Polio'], mmr: ['MMR', 'Masern', 'Röteln', 'Varizellen'], tbe: ['FSME'], flu: ['Grippe', 'Covid-19'],
  other: ['Hepatitis B', 'Hepatitis A+B', 'HPV', 'Pneumokokken PPV23', 'Pneumokokken PCV20', 'Meningokokken ACWY', 'Meningokokken B', 'Herpes zoster', 'RSV', 'Covid-19', 'Grippe', 'FSME', 'MMR', 'dT'],
}
const choice = (label: string) => CHOICES.find(c => c.label === label)!

const same = (a: Antigen[], b: Antigen[]) => a.length === b.length && a.every(x => b.includes(x))
/** Apple Vision writes some Latin handwriting in Cyrillic letters that look alike: "Нахіgrр", "Гаврен". */
const CYRILLIC = /\p{Script=Cyrillic}/u

// ---- small pieces ---------------------------------------------------------------------------------
export function sectionOf(title: string): Section {
  const t = plain(title)
  if (/dipht|diphter|tetan|difter/.test(t)) return 'dtp'
  if (/masem|masern|rougeole|oreillon|morbill|mumps/.test(t)) return 'mmr'
  if (/fsme|enzephal|encephal|zeck|tique/.test(t)) return 'tbe'
  if (/grippe|influenza|covid/.test(t)) return 'flu'
  return 'other'
}
const REPORTED = ['ltpat', 'ltpatient', 'lautpatient', 'selonpatient', 'selonpat', 'selonlepatient', 'gemasspatient', 'anamnestisch', 'lautanamnese', 'secondopaziente', 'mundlich']
const isReported = (lines: string[]) => lines.some(l => { const t = plain(l); return t.length >= 4 && t.length < 24 && REPORTED.some(r => 1 - distance(t, r, true) / Math.max(r.length, t.length) > 0.78) })
const isCopied = (s: string) => /recopi|copi[eé]|[uü]bertrag|kopiert|abgeschrieben/i.test(s)

// Lines that say an entry is no vaccination. They are never read as a vaccine name.
/** Crossed out, a mistake, not given, refused or put off: the vaccine on that row was not given then. */
const STRUCK = /irrtum|irrt[uü]mlich|falsch(e[rsn]?)?\s+(person|patient|eingetragen|eintrag)|fehleintrag|nicht\s+(verabreicht|geimpft|gegeben|gemacht|erfolgt|durchgef[uü]hrt|appliziert)|storniert|annulliert|ung[uü]ltig|gestrichen|abgesagt|verschoben|abgelehnt|verweigert|\bannul[eé]e?\b|\bnon\s+(administr|fait|effectu|vaccin|fatt|somministr|eseguit)|\bpas\s+(fait|administr|vaccin)|erreur|\breport[eé]e?\b|\brefus[eé]e?\b|annullat[oa]|errore|rinviat[oa]|rifiutat[oa]|not\s+(given|administered|done)|cancel+ed|wrong\s+patient|in\s+error|\bvoid\b/i
/** A test result ("Röteln-IgG negativ", "Anti-HBs 312 IE/l"). */
const TEST = /\b[il1]g[gm]\b|titer|titre|titolo|s[eé]rolog|sierolog|anti-?\s?hb[sce]|hbs-?\s?ak\b|antik[oö]rper|anticorps|anticorpi|antibod|\bm?(ie|iu|ui|u)\s?\/\s?m?l\b|quantiferon|mantoux|tuberkulin|tuberculin/i
/** A vaccination still to come ("→ MMR impfen", "Booster empfohlen"). "Rappel" or "Booster" alone is a dose that was given. */
const PLAN = /\bimpfen\b|empfohlen|empfehlung|f[aä]llig|geplant|vorgesehen|\bn[aä]chste|recommand|\bpr[eé]vue?\b|[aà]\s+(faire|pr[eé]voir|vacciner)|prochain|\br[do]v\b|raccomand|previst[oa]|da\s+(fare|vaccinare)|prossim[oa]|recommended|planned|\bnext\b/i
/** Immunoglobulin protects for a few weeks and is no vaccination, even with "Tetanus" in front of it. Cut out of its line: a vaccine may stand next to it. */
const PASSIVE = /\S*[il1]mmun-?o?glob\S*|immune\s+globulin|\S*gamma-?\s?globulin\S*|\S*hyperimmun\S*|\b(hbig|hrig)\b|tetagam|tetabulin|hepatect\S*|berirab|imogam\S*|hyperhep\S*|hyperrab\S*|varitect\S*|varizig|zutectra|beriglobin|rhophylac/gi
const isPassive = (l: string) => l.search(PASSIVE) >= 0

/** Most looks spell out one complete date, and this person cannot have it: before birth or still to come. */
function impossible(readings: string[], from: Iso, to: Iso): boolean {
  const full = readings.map(dateLine).filter(dateLike).map(s => s.replace(/\s/g, '').match(/^(\d{1,2})\.(\d{1,2})\.((?:19|20)\d\d)$/)).map(m => (m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= daysIn(+m[3], +m[2]) ? iso(+m[3], +m[2], +m[1]) : undefined))
  return full.filter(d => d && (d < from || d > to)).length * 2 > full.length
}

const common = (a: string[]) => { const n = new Map<string, number>(); for (const x of a) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((x, y) => y[1] - x[1])[0]?.[0] }
const EARLIEST: Partial<Record<Antigen, Iso>> = { COV: '2020-12-01', RSV: '2023-06-01', ZOS: '2018-01-01', HPV: '2006-06-01', TBE: '1973-01-01', HBV: '1981-06-01', MenB: '2013-01-01', PCV20: '2022-01-01' }

/** The dates an entry may stand for, as the rule engine wants them. */
export function spread(o: Pick<DateOption, 'iso' | 'precision'>): Iso[] {
  const [y, m] = parts(o.iso)
  if (o.precision === 'year') return [iso(y, 7, 1), iso(y, 1, 1), iso(y, 12, 31)]
  if (o.precision === 'month') return [iso(y, m, 15), iso(y, m, 1), iso(y, m, daysIn(y, m))]
  return [o.iso]
}

// ---- person page ------------------------------------------------------------------------------------
type Place = [string, string, Canton, number, number]
export function findPlace(text: string): { label: string; canton: Canton; score: number } | undefined {
  const zip = text.replace(/[oO](?=\d)|(?<=\d)[oO]/g, '0').match(/\b(\d{4})\b/)?.[1], town = plain(text.replace(/\d/g, ' '))
  if (!zip) return
  const all = places as unknown as Place[], like = (p: Place) => (town ? 1 - distance(town, plain(p[1]), true) / Math.max(town.length, plain(p[1]).length) : 0.5)
  const list = all.filter(p => p[0] === zip).map(p => ({ label: `${p[0]} ${p[1]}`, canton: p[2], score: like(p) }))
  // a number the list does not hold ("3000 Bern", a post-office number): the town of that name nearby, never certain
  const near = list.length ? [] : all.filter(p => p[0].slice(0, 3) === zip.slice(0, 3) && like(p) >= 0.6).map(p => ({ label: `${zip} ${p[1].replace(/\s+\d+$/, '')}`, canton: p[2], score: Math.min(like(p), 0.6) }))
  return [...list, ...near].sort((a, b) => b.score - a.score)[0]
}

/** A handwritten capital is often read as a small letter. Family names such as "von Arx" keep theirs. */
const capital = (s: string, family = false) => (family && /^(von|vom|van|zu|zum|zur|af|de|du|des|di|da|del|della|la|le) /i.test(s) ? s : s.replace(/^\p{Ll}/u, c => c.toUpperCase()))

// The recogniser finds the person's fields by their printed labels, but it expects one column of labels with the writing to
// their right. The BAG card puts "Vorname" beside "Name", the BAG form writes everything on one line, and a photo may hold two
// booklets. So the page's own lines are read here as well, and where the two disagree, the lines win.
type PersonKey = keyof RawPage['person']
type Line = RawPage['lines'][number]
/** "Vorname" before "Name" and "Cognome" before "Nome": the one contains the other. The first language is enough. */
const LABELS: [PersonKey, RegExp][] = [
  ['firstName', /^(vornamen?|pr[ée]noms?|first\s+names?|given\s+names?)\b/i],
  ['name', /^(nachname|familienname|nom\s+de\s+famille|cognome|surname|last\s+name|family\s+name|name|nom)\b/i],
  ['firstName', /^nome\b/i],
  ['birth', /^(geburtsdatum|geburtstag|geb\.?\s*-?\s*datum|geboren(\s+am)?|geb\.(\s*am)?|date\s+de\s+naissance|n[ée]\(?e?\)?\s+le|data\s+di\s+nascita|nat[oa](\/a)?\s+il|date\s+of\s+birth|born)/i],
  ['sex', /^(geschlecht|sexe|sesso|sex|gender)\b/i],
  ['address', /^(wohnadresse|adresse|indirizzo|address)\b/i],
]
/** Labels that are not about this person: "Nom commercial", "Name des Impfstoffs", the doctor, the parents. */
const NOT_PERSON = /commercia|impfstoff|vaccin|arzt|[aä]rztin|m[ée]decin|medic|doctor|clinic|stempel|timbre|timbro|unterschrift|signature|firma|\blot\b|charge|mutter|vater|eltern|parents|m[eè]re|p[eè]re|genitori|madre|padre/i
const mid = (b: Box) => b.y + b.h / 2, end = (b: Box) => b.x + b.w, rect = ({ x, y, w, h }: Box): Box => ({ x, y, w, h })
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }

/** A printed label, and what was written after it on the same line ("Prénom: Bertrand", "Cognome:Pittet"). */
function labelOf(l: Line): { key: PersonKey; value: string } | undefined {
  const s = l.s.trim().replace(/^[^\p{L}]+/u, '')
  const hit = LABELS.find(([, re]) => re.test(s))
  if (!hit) return
  const colon = s.indexOf(':'), head = colon >= 0 ? s.slice(0, colon) : s.match(hit[1])![0]
  if (head.length > 40 || NOT_PERSON.test(colon >= 0 ? head : s)) return
  // the same label in another language ("date of birth / né(e) le") is no value
  const rest = colon >= 0 ? s.slice(colon + 1) : s.slice(head.length).replace(/^\s*[/|·•].*$/, '')
  return { key: hit[0], value: rest.replace(/^[\s:.\-–]+/, '').trim() }
}

interface Seen { s: string; c: number; box: Box }
type Fields = Partial<Record<PersonKey, Seen>>
/** The person's fields where the printed labels put them: one column of labels or two, the writing beside a label or a little lower, a second booklet beside the first. */
export function personFromLines(lines: Line[]): { at: Fields; second: Fields } {
  const labels = lines.flatMap(l => { const x = labelOf(l); return x ? [{ ...x, l, col: 0 }] : [] })
  if (!labels.length) return { at: {}, second: {} }
  const lh = median(labels.map(x => x.l.h))
  // columns of labels, left to right
  const byX = [...labels].sort((a, b) => a.l.x - b.l.x)
  byX.forEach((x, i) => { x.col = !i ? 0 : byX[i - 1].col + (x.l.x - byX[i - 1].l.x > 4 * lh ? 1 : 0) })
  const limit = (col: number) => byX.find(x => x.col > col)?.l.x ?? Infinity, cols = [...new Set(byX.map(x => x.col))]
  const gaps = cols.flatMap(c => labels.filter(x => x.col === c).map(x => mid(x.l)).sort((a, b) => a - b).flatMap((y, i, a) => (i && y - a[i - 1] > lh ? [y - a[i - 1]] : [])))
  const pitch = gaps.length ? median(gaps) : 3 * lh
  // Each written line belongs to the label beside it, or a little above it: the usual drop on this page decides between two.
  const free = lines.filter(l => !labels.some(x => x.l === l) && /[\p{L}\d]/u.test(l.s))
  const near = free.map(v => ({ v, to: labels.filter(x => !x.value && v.x >= end(x.l) - lh && v.x - end(x.l) <= 14 * lh && v.x < limit(x.col) && mid(v) - mid(x.l) > -0.5 * pitch && mid(v) - mid(x.l) < 0.9 * pitch) }))
  const alone = near.filter(n => n.to.length === 1).map(n => mid(n.v) - mid(n.to[0].l)), drop = alone.length >= 2 ? median(alone) : 0
  const mine = new Map<(typeof labels)[number], Line[]>()
  for (const { v, to } of near) if (to.length) { const x = to.reduce((a, b) => (Math.abs(mid(v) - mid(b.l) - drop) < Math.abs(mid(v) - mid(a.l) - drop) ? b : a)); mine.set(x, [...(mine.get(x) ?? []), v]) }
  const valueOf = (x: (typeof labels)[number]): Seen | undefined => {
    if (x.value) return { s: x.value, c: x.l.c, box: rect(x.l) }
    const got = (mine.get(x) ?? []).sort((a, b) => a.x - b.x), row = got.slice(0, 1)
    for (const v of got.slice(1)) if (Math.abs(mid(v) - mid(row.at(-1)!)) < 0.5 * lh && v.x - end(row.at(-1)!) < 2 * lh) row.push(v)
    if (!row.length) return
    const y = Math.min(...row.map(r => r.y))
    return { s: row.map(r => r.s).join(' '), c: Math.min(...row.map(r => r.c)), box: { x: row[0].x, y, w: end(row.at(-1)!) - row[0].x, h: Math.max(...row.map(r => r.y + r.h)) - y } }
  }
  // A column that repeats a field belongs to a second person: two booklets in one photo. The first in reading order counts.
  const seen = new Set<PersonKey>()
  let other = Infinity
  for (const c of cols) { const ks = labels.filter(x => x.col === c).map(x => x.key); if (ks.some(k => seen.has(k))) { other = c; break } for (const k of ks) seen.add(k) }
  const at: Fields = {}, second: Fields = {}
  for (const x of [...labels].sort((a, b) => a.col - b.col || a.l.y - b.l.y)) {
    const v = valueOf(x), into = x.col >= other || at[x.key] ? second : at
    if (v && !into[x.key]) into[x.key] = v
  }
  // the town is written on the line below the street
  const street = at.address
  if (street) {
    const col = labels.find(x => x.key === 'address' && x.col < other)?.col ?? 0
    const town = free.filter(v => mid(v) - mid(street.box) > 0.5 * pitch && mid(v) - mid(street.box) < 1.8 * pitch && Math.abs(v.x - street.box.x) < 8 * lh && v.x < limit(col)).sort((a, b) => mid(a) - mid(b))[0]
    if (town) at.address2 = { s: town.s, c: town.c, box: rect(town) }
  }
  return { at, second }
}

/** What a name field may hold: letters, never a date. */
const nameLike = (s: string) => /\p{L}{2}/u.test(s) && !/\d{1,2}\s?[./]\s?\d{1,2}\s?[./]\s?\d{2,4}|\d{4}/.test(s)

function personOf(page: RawPage, pn: number, visit: Iso): PersonRead | undefined {
  const p = page.person ?? {}, lines = personFromLines(page.lines ?? [])
  const has = (k: PersonKey) => (p[k]?.readings ?? []).some(r => r.s.trim())
  if (!Object.keys(lines.at).length && !(Object.keys(p) as PersonKey[]).some(has)) return
  // the recogniser gave two fields the same place: it took a two-column page for one column
  const twice = Object.keys(lines.second).length > 0, broken = twice || (!!p.name && !!p.firstName && Math.abs(p.name.box.x - p.firstName.box.x) < 2 && Math.abs(p.name.box.y - p.firstName.box.y) < 2)
  const fits = (k: PersonKey, s: string) => (k === 'name' || k === 'firstName' ? nameLike(s) : k === 'birth' ? /\d.*\d/.test(s) : true)
  const from: Partial<Record<PersonKey, 'looks' | 'line'>> = {}
  const field = (k: PersonKey): { readings: Look[]; box: Box } | undefined => {
    // read several times where the recogniser looked: better than one reading of a line, unless it looked in the wrong place
    const a = p[k], b = lines.at[k]
    if (has(k) && !broken && a!.readings.some(r => fits(k, r.s))) { from[k] = 'looks'; return a }
    if (b && fits(k, b.s)) { from[k] = 'line'; return { readings: [{ s: k === 'birth' ? gridDate(b.s) : b.s, c: b.c }], box: b.box } }
    if (!broken && has(k)) { from[k] = 'looks'; return a }
  }
  const got = Object.fromEntries((['name', 'firstName', 'birth', 'sex', 'address', 'address2', 'allergies', 'remarks'] as const).map(k => [k, field(k)])) as Partial<Record<PersonKey, { readings: Look[]; box: Box }>>
  const text = (k: PersonKey) => (got[k]?.readings ?? []).map(r => r.s.replace(/ ¦ /g, ' ').replace(/\s*-\s*/g, '-').trim()).filter(Boolean)
  const from112 = `${parts(visit)[0] - 112}-01-01`
  const births = text('birth'), options = dateOptions(births, from112, visit, usesSlashes(births)).filter(o => o.precision === 'day')
  const keep = options.filter(o => o.cost <= options[0].cost + 0.3).slice(0, 3)
  // the other person's birth date is kept apart: it must not make their entries possible for this person
  const theirs = lines.second.birth ? dateOptions([gridDate(lines.second.birth.s)], from112, visit, false).filter(o => o.precision === 'day')[0]?.iso : undefined
  const towns = [...text('address2'), ...text('address')].map(findPlace).filter(x => !!x).sort((a, b) => b.score - a.score), place = towns[0]
  const sexes = text('sex').map(s => s.toLowerCase().replace(/[^a-zäé]/g, ''))
  const sex = sexes.some(s => ['m', 'männlich', 'masculin', 'masch'].includes(s)) ? 'm' : sexes.some(s => ['w', 'f', 'weiblich', 'féminin', 'femm'].includes(s)) ? 'f' : undefined
  const boxes: PersonRead['boxes'] = {}
  for (const [k, v] of Object.entries(got)) if (v) boxes[k] = { page: pn, box: v.box }
  const name = capital(common(text('name')) ?? '', true), firstName = capital(common(text('firstName')) ?? '')
  return {
    name, firstName, birth: keep.map(o => o.iso),
    // one reading of a line is never certain, nor is a page with two people on it
    birthLevel: !keep.length ? 'unclear' : keep.length > 1 || keep[0].cost > 0.6 || from.birth === 'line' || twice ? 'check' : 'sure',
    nameLevel: !name && !firstName ? 'unclear' : from.name === 'line' || from.firstName === 'line' || twice || !name || !firstName ? 'check' : 'sure',
    sex, address: common(text('address')), allergies: common(text('allergies')), remarks: common(text('remarks')),
    place: place?.label, residence: place && CANTONS.includes(place.canton) ? place.canton : undefined, placeLevel: !place ? 'unclear' : place.score < 0.65 || from.address2 === 'line' ? 'check' : 'sure', boxes,
    ...(twice ? { other: theirs ? { birth: theirs } : {} } : {}),
  }
}

/** Fields from whichever photo shows them; photos that disagree on the birth date leave it to the pharmacist. */
function personFrom(pages: RawPage[], visit: Iso): PersonRead | undefined {
  const all = pages.flatMap((p, i) => { const x = personOf(p, i, visit); return x ? [x] : [] })
  if (!all.length) return
  const rank = (l: Level) => (l === 'sure' ? 0 : l === 'check' ? 1 : 2)
  const best = <T,>(list: T[], level: (x: T) => Level) => [...list].sort((a, b) => rank(level(a)) - rank(level(b)))[0]
  // between photos read equally well, the one whose names are plain words: "LUKAS" over "(ukas"
  const plainNames = (x: PersonRead) => [x.name, x.firstName].filter(s => /^\p{L}[\p{L}\s'’.-]*$/u.test(s)).length
  const named = [...all.filter(x => x.name || x.firstName)].sort((a, b) => rank(a.nameLevel) - rank(b.nameLevel) || plainNames(b) - plainNames(a))[0]
  const dated = all.filter(x => x.birth.length), born = best(dated, x => x.birthLevel)
  const placed = best(all.filter(x => x.place), x => x.placeLevel), first = named ?? born ?? all[0]
  const agree = dated.every(x => x.birth[0] === born?.birth[0])
  const boxes: PersonRead['boxes'] = { ...first.boxes }
  for (const [x, keys] of [[named, ['name', 'firstName']], [born, ['birth']], [placed, ['address', 'address2']]] as const) for (const k of keys) if (x?.boxes[k]) boxes[k] = x.boxes[k]
  return {
    ...first, name: named?.name ?? '', firstName: named?.firstName ?? '', nameLevel: named?.nameLevel ?? 'unclear',
    birth: [...new Set([...(born?.birth ?? []), ...dated.flatMap(x => x.birth)])].slice(0, 4), birthLevel: !born ? 'unclear' : agree ? born.birthLevel : 'check',
    place: placed?.place, residence: placed?.residence, placeLevel: placed?.placeLevel ?? 'unclear', address: placed?.address ?? first.address,
    sex: first.sex ?? all.find(x => x.sex)?.sex, boxes, ...(all.find(x => x.other) ? { other: all.find(x => x.other)!.other } : {}),
  }
}

/** The BAG form has its birth date on a printed line ("Geburtsdatum: 01.02.96") that the person finder may miss. Never certain. */
function birthFromLines(pages: RawPage[], visit: Iso): PersonRead | undefined {
  const looks: string[] = []
  for (const p of pages) for (const l of p.lines ?? []) {
    const m = l.s.match(/(?:geburtsdatum|date de naissance|data di nascita)\s*:?\s*(.*)$/i)
    if (!m) continue
    if (/\d.*\d/.test(m[1])) looks.push(gridDate(m[1]))
    else for (const r of p.lines) if (r !== l && r.x > l.x + l.w - 5 && r.x < l.x + l.w + 250 && Math.abs(r.y + r.h / 2 - l.y - l.h / 2) < Math.max(l.h, 14)) looks.push(gridDate(r.s))
  }
  const options = dateOptions(looks.filter(s => /\d.*\d/.test(s)), `${parts(visit)[0] - 112}-01-01`, visit, usesSlashes(looks)).filter(o => o.precision === 'day' && o.cost < 1.1)
  if (!options.length) return
  const keep = options.filter(o => o.cost <= options[0].cost + 0.3).slice(0, 3)
  return { name: '', firstName: '', nameLevel: 'unclear', birth: keep.map(o => o.iso), birthLevel: 'check', placeLevel: 'unclear', boxes: {} }
}

// ---- booklets with another layout ------------------------------------------------------------------
/** A date nobody announced is a vaccination if a vaccine stands next to it. Whether left or right is the same for a whole column. */
function withVaccine(rows: RawRow[]): RawRow[] {
  const score = (l?: Look[]) => (l?.length ? nameOptions(l.map(v => v.s), 'other')[0]?.score ?? 0 : 0), good = (x: number) => (x >= 0.62 ? x : 0)
  const sides = (list: RawRow[]) => {
    const rated = list.map(row => ({ row, right: score(row.vaccine), left: score(row.left) })), sum = (s: 'left' | 'right') => rated.reduce((n, r) => n + good(r[s]), 0), usual = sum('left') > sum('right') ? 'left' as const : 'right' as const
    return { rated, usual, named: rated.filter(r => good(r[usual])).length }
  }
  let use = sides(rows)
  // a printed list may have other columns between the date and the vaccine
  if (use.named * 2 < rows.length) { const far = sides(rows.map(r => ({ ...r, vaccine: r.farRight ?? [], left: r.farLeft ?? [] }))); if (far.named > use.named) use = far }
  const { rated, usual, named } = use
  return rated.flatMap(r => {
    const side = good(r[usual]) || !good(r[usual === 'left' ? 'right' : 'left']) ? usual : usual === 'left' ? 'right' : 'left'
    if (!good(r[side]) && named < 2) return [] // a birth date, a stamp, the date of printing
    return [side === 'left' ? { ...r.row, vaccine: r.row.left!, vaccineBox: r.row.leftBox!, rowBox: r.row.leftRowBox! } : r.row]
  })
}
/** Columns of a grid (one line per disease) are not in order of time, lists are. */
const ordered = (rows: DateOption[][]) => { const d = rows.flatMap(r => r.slice(0, 1).map(o => o.iso)); return d.filter((x, i) => i > 0 && x >= d[i - 1]).length >= (d.length - 1) * 0.75 }
/** "Andere Impfungen" is one page of several. A page headed "Impfungen" holds everything, so only its entries say what has been seen. */
const seen = (a: Antigen[]): Section[] => { const s = (['dtp', 'mmr', 'tbe', 'flu'] as const).filter(x => a.some(y => y !== 'COV' && FIT[x].includes(y))); return s.length ? s : ['other'] }
const holdsAll = (title: string) => sectionOf(title) === 'other' && !/ander|autre|altr|other|weiter|divers/.test(plain(title))

// ---- everything together --------------------------------------------------------------------------------
/** Sharpness below which a photo is to be taken again, and nothing on it counts as certain. The two photos of B10
 *  (5 Dec 2026), at 0.52 and 0.53, lost half their entries without a sign; the 61 other test photos read 0.62 and more. */
export const SOFT = 0.58

/** Whole-page OCR can see a second line that the smaller date crop missed. */
function splitDateFromPage(row: RawRow, page: RawPage, next?: RawRow): string | undefined {
  const partials = new Set(row.date.map(d => unfinishedDate(d.s.split(' ¦ ', 1)[0])).filter(Boolean))
  if (partials.size !== 1) return
  const [partial] = partials
  const cell = row.dateBox
  const bottom = Math.min(row.rowBox.y + row.rowBox.h, next?.dateBox.y ?? Infinity)
  // Native full-page text uses a vertical centre. Keep both lines inside this row and date column.
  const lines = (page.lines ?? []).filter(l => l.y >= cell.y && l.y < bottom && l.x + l.w / 2 > cell.x && l.x + l.w / 2 < cell.x + cell.w)
  const anchors = lines.filter(l => unfinishedDate(l.s) === partial && l.y < cell.y + cell.h)
  if (anchors.length !== 1) return
  const [anchor] = anchors
  const years = lines.filter(l => l.y > anchor.y && l.y - anchor.y <= Math.max(anchor.h, l.h) * 2.5 && standaloneYear(l.s))
  if (years.length !== 1) return
  return dateLine(`${anchor.s} ¦ ${years[0].s}`) || undefined
}

export function parseBooklet(pages: RawPage[], visit: Iso, birthGiven?: Iso): Reading {
  const person = personFrom(pages, visit) ?? birthFromLines(pages, visit)
  if (person && !person.birth.length) { const b = birthFromLines(pages, visit); if (b) Object.assign(person, { birth: b.birth, birthLevel: b.birthLevel }) }
  const birth = birthGiven ?? person?.birth.at(-1) ?? `${parts(visit)[0] - 112}-01-01`
  const earliest = person?.birth.length ? min(birth, ...person.birth) : birth
  const entries: Entry[] = [], sections = new Set<Section>(), blurred: number[] = [], empty: number[] = [], loose: number[] = []

  pages.forEach((page, pn) => {
    const grid = gridTable(page)
    const tables = grid ? [grid] : (page.tables ?? []).map(t => (t.loose ? { ...t, rows: withVaccine(t.rows) } : t)).filter(t => !t.loose || t.rows.length)
    if (!tables.length && !Object.keys(page.person ?? {}).length) empty.push(pn)
    if (tables.some(t => t.loose)) loose.push(pn)
    const sharps = tables.flatMap(t => t.rows.map(r => r.sharp)).sort((a, b) => a - b), usual = sharps[Math.floor(sharps.length / 2)] ?? 1
    const soft = page.crisp > 0 && page.crisp < SOFT // nothing on an unsharp photo counts as certain
    if (soft) blurred.push(pn)
    // Stickers stuck over each other can make the recogniser find one table several times, with a date for a title. A row lying
    // on a row of a better table of the same photo is that row again (S28 of 5 Dec 2026: one flu shot three times, all "certain").
    const worth = (t: (typeof tables)[number]) => (dateLike(t.title) || !/\p{L}{3}/u.test(t.title) ? 0 : 1000) + t.rows.length
    const onTop = (a: Box, b: Box) => { const w = Math.min(end(a), end(b)) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 && w * h > 0.5 * Math.min(a.w * a.h, b.w * b.h) }
    const again = new Set(tables.flatMap((t, i) => t.rows.filter(r => tables.some((u, j) => j !== i && (worth(u) > worth(t) || (worth(u) === worth(t) && j < i)) && u.rows.some(q => onTop(q.rowBox, r.rowBox))))))
    tables.forEach((table, tn) => {
      const section = sectionOf(table.title)
      const mixed = table.loose || holdsAll(table.title)
      if (!mixed) sections.add(section)
      const slash = usesSlashes(table.rows.flatMap(r => r.date.map(d => d.s)))
      const work = table.rows.map((row, i) => {
        const texts = row.vaccine.map(v => v.s), all = texts.join(' ¦ '), lines = [...new Set(all.split(' ¦ '))]
        // what the booklet says against the entry: on the row, next to the date or in the margin (one line per look, to find the usual wording)
        const looks = texts.flatMap(t => t.split(' ¦ ')).map(l => l.trim()), margin = [...row.date.flatMap(d => d.s.split(' ¦ ').slice(1)), ...row.notes].map(l => l.trim())
        const struck = [...looks, ...margin].filter(l => STRUCK.test(l)), aside = looks.filter(l => TEST.test(l) || PLAN.test(l)), passive = looks.filter(isPassive)
        const noIg = passive.length ? texts.map(t => t.replace(PASSIVE, ' ')) : texts
        const input = struck.length || aside.length ? noIg.map(t => t.split(' ¦ ').filter(l => !STRUCK.test(l) && !TEST.test(l) && !PLAN.test(l)).join(' ¦ ')) : noIg
        let names = nameOptions(input, section), weak = false
        // The recogniser sometimes cuts the vaccine cell too small and keeps only the batch number ("Lot V5B27"); the page's own lines
        // inside the row may hold the name (S26 of 5 Dec 2026: "Vaxigrip Tetra"). Found that way, a name is to be checked.
        if (!((names[0]?.score ?? 0) >= 0.62) && !struck.length && !aside.length && !passive.length) {
          const inside = (page.lines ?? []).filter(l => l.x >= end(row.dateBox) - 4 && l.x < end(row.rowBox) && mid(l) > row.rowBox.y && mid(l) < row.rowBox.y + row.rowBox.h && !dateLike(l.s))
            .map(l => l.s).filter(l => !STRUCK.test(l) && !TEST.test(l) && !PLAN.test(l) && !isPassive(l))
          const more = inside.length ? nameOptions([...input, inside.join(' ¦ ')], section) : []
          if ((more[0]?.score ?? 0) >= 0.62) { names = more; weak = true }
        }
        // A name made only of Cyrillic look-alikes ("Нахіgrр" for Vaxigrip) is a guess, however well it fits.
        if (!weak && names[0] && CYRILLIC.test(input.join(' '))) {
          const latin = input.map(t => t.split(' ¦ ').filter(l => !CYRILLIC.test(l)).join(' ¦ ')).filter(Boolean)
          weak = !latin.length || !same(nameOptions(latin, section)[0]?.name.antigens ?? [], names[0].name.antigens)
        }
        const top = names[0], antigens = top?.name.antigens ?? []
        const e = all.match(/EXP[.:]*\s*(\d{2})[./](\d{4})/i), exp = e && +e[1] >= 1 && +e[1] <= 12 ? iso(+e[2], +e[1], daysIn(+e[2], +e[1])) : undefined
        const s = all.match(/(?:grippe|influenza)\s*(20\d\d)\s*\/\s*(\d\d)/i), seasonStart = s ? +s[1] : undefined
        const readings = row.date.map(d => d.s)
        const normal = dateOptions(readings, earliest, visit, slash)
        const hasCompleteReading = readings.some(s => /^\d{1,2}[.,]\s*\d{1,2}[.,]\s*\d{2,4}$/.test(dateLine(s)))
        const recovered = !table.grid && !table.loose && !hasCompleteReading
          ? splitDateFromPage(row, page, table.rows[i + 1]) : undefined
        const candidate = recovered && dateOptions([recovered], earliest, visit, slash).find(o => o.precision === 'day' && o.cost === 0)
        const options = (candidate ? [candidate] : normal).map(o => {
          let cost = o.cost
          if (exp && o.iso > exp) cost += 1
          else if (exp && o.precision === 'day' && daysBetween(o.iso, exp) > 5 * 366) cost += 0.6
          if (seasonStart && o.precision === 'day' && (o.iso < iso(seasonStart, 8, 1) || o.iso > iso(seasonStart + 1, 7, 31))) cost += 0.8
          const early = antigens.some(a => EARLIEST[a] && o.iso < EARLIEST[a]!)
          if (early) cost += 0.8
          return { ...o, cost, early }
        }).sort((a, b) => a.cost - b.cost)
        return { row, names, weak, options, exp, lines, all, noIg, struck, aside, passive, recovered: candidate ? recovered : undefined }
      })
      const totals = !table.loose || ordered(work.map(w => w.options)) ? inOrder(work.map(w => w.options)) : work.map(w => w.options.map(o => o.cost))
      work.forEach(({ row, names, weak, options, exp, lines, all, noIg, struck, aside, passive, recovered }, rn) => {
        if (again.has(row)) return
        const ranked = options.map((o, i) => ({ ...o, total: totals[rn][i] })).sort((a, b) => a.total - b.total)
        const id = `p${pn}t${tn}r${rn}`
        const smudged = !soft && (sharps.length >= 3 ? row.sharp < usual * 0.75 : row.sharp < 0.45)
        const best = ranked[0], close = best ? ranked.filter(o => o.cost < 1.1 && (o.total <= best.total + 0.36 || (o.precision === 'day' && !!best.oneMore?.includes(o.iso)))).slice(0, 4) : []
        const split = !!best?.instead && best.against >= 2 && best.against >= row.date.length * 0.2
        let dateLevel: Level = !best || best.cost >= 1.1 ? 'unclear' : close.length > 1 || best.cost > 0.66 || soft || split || impossible(row.date.map(d => d.s), earliest, visit) ? 'check' : 'sure'
        if (recovered && dateLevel === 'sure') dateLevel = 'check'
        // a rebuilt row has one reading only: certain only if the recogniser was
        if (table.grid && dateLevel === 'sure' && row.date.some(d => d.c < 1)) dateLevel = 'check'
        // Most looks at the recogniser's lowest confidence: even when they agree, it was guessing (S28: "29.10.19" for 22.10.19)
        if (dateLevel === 'sure' && row.date.length >= 3 && median(row.date.map(d => d.c)) < 0.35) dateLevel = 'check'
        // A vaccine that did not exist yet makes another reading likelier, but decides nothing alone: the date may be right and the name wrong.
        const older = best && ranked.find(o => o.early && o.iso !== best.iso && o.cost - 0.8 <= best.cost)
        if (older && dateLevel === 'sure') dateLevel = 'check'
        let dates: Iso[] = [], precision: Dose['precision'] = 'day'
        if (best && smudged) {
          // Part of the date is not legible. Month and year count only if nearly all looks agree on them.
          const month = best.iso.slice(0, 7)
          const agree = best.precision === 'day' && row.date.map(d => dateLine(d.s)).filter(s => s.includes(month.slice(2, 4)) && s.replace(/\D/g, '').includes(month.slice(5))).length >= row.date.length * 0.6
          dateLevel = 'unclear'
          if (agree) { precision = 'month'; dates = spread({ iso: best.iso, precision: 'month' }) } else { precision = 'year'; dates = spread({ iso: best.iso, precision: 'year' }) }
        } else if (best && dateLevel !== 'unclear') {
          precision = best.precision
          dates = [...new Set([...spread(best), ...[...close.slice(1), ...(split ? [best.instead!] : []), ...(older ? [older] : [])].filter(o => o.precision === best.precision || best.precision === 'day').map(o => o.iso)])]
        }
        if (!dates.length) {
          // Nothing legible: all that is known is what stands above and below.
          const before = entries.filter(x => x.id.startsWith(`p${pn}t${tn}`) && x.dateLevel === 'sure').at(-1)?.dose.dates[0]
          const next = work.slice(rn + 1).map((w, i) => ({ w, t: totals[rn + 1 + i] })).find(x => x.w.options.length)?.w.options[0]?.iso
          const a = max(earliest, before ?? earliest), b = next && next > a ? next : visit
          precision = 'range'; dates = [addDays(a, Math.floor(daysBetween(a, b) / 2)), a, b]
        }

        const top = names[0], known = !!top && top.score >= 0.62
        // The booklet itself says this is no vaccination: crossed out, a test, a plan, immunoglobulin alone. It counts as nothing until the
        // pharmacist says otherwise; the vaccine the row names stays an alternative, so that the result shows whether it matters.
        const marked = struck.length > 0 || ((aside.length > 0 || passive.length > 0) && !known)
        // inside a test or a plan only a clearly written name counts ("→ MMR impfen"), not "Booster" or a two-letter word that looks like "Te"
        const said = marked && !known ? nameOptions(noIg, section) : names, named = marked && (known || (said[0]?.score ?? 0) >= 0.8) ? said : []
        // a crossed-out name may be misread like any other; a test or a plan offers only the vaccine it names best
        const instead = named.length ? [named[0], ...(struck.length ? rivalsOf(named) : [])].slice(0, 4).map(n => ({ label: n.name.label, antigens: n.name.antigens })) : []
        const why = common(struck.length ? struck : [...aside, ...passive]) ?? ''
        const rivals = known && !marked ? rivalsOf(names).slice(0, 3).map(r => ({ label: r.name.label, antigens: r.name.antigens })) : []
        // On a page for one disease an illegible name still has an obvious meaning; it only has to be checked.
        const onlyOne = !marked && !known && (section === 'mmr' || section === 'tbe')
        const nameLevel: Level = marked || onlyOne ? 'check' : !known ? 'unclear' : rivals.length || weak || top.score < 0.72 || passive.length || (soft && !top.exact) || (table.grid && row.vaccine.some(v => v.c < 1) && !top.exact) ? 'check' : 'sure'
        const guess = choice(UNKNOWN[section][0])
        const written = known ? row.vaccine.flatMap(v => cleaned(v.s)).find(l => strict(l) === top.name.text) : undefined
        const what: Pick<Dose, 'antigens' | 'label' | 'others'> = marked ? { antigens: [], label: struck.length && instead.length ? `${instead[0].label} – ${why}` : why, ...(instead.length ? { others: instead } : {}) }
          : known ? { antigens: top.name.antigens, label: top.name.brand || written?.toLowerCase() === top.name.label.toLowerCase() ? top.name.label : written?.replace(/\s+/g, ' ') ?? top.name.label, ...(rivals.length ? { others: rivals } : {}) }
          : { antigens: onlyOne ? guess.antigens : [], label: onlyOne ? guess.label : cleaned(all)[0] ?? '?', others: UNKNOWN[section].slice(onlyOne ? 1 : 0).map(choice) }
        const often = (list: string[]) => { const c = common(list.map(x => x.trim()).filter(x => /[\wа-я]/i.test(x))); return c ? [c] : [] }
        const notes = [...new Set([...often(row.date.flatMap(d => d.s.split(' ¦ ').slice(1))), ...often(row.vaccine.flatMap(v => v.s.split(' ¦ ')).filter(l => /^\s*(\d|[lI])\s?[./]?\s?$|\b\d\s?x\b|booster|auffrisch|rappel|reise|voyage|recopi/i.test(l) && l.length < 30)), ...often(struck), ...often(aside), ...often(passive)])].filter(x => plain(x) !== top?.name.key)
        entries.push({
          id, page: pn, section,
          dose: {
            id, dates, precision, ...what,
            ...(isReported([...lines, ...row.date.flatMap(d => d.s.split(' ¦ ').slice(1)), ...row.notes]) ? { reported: true } : {}),
          },
          dateLevel, nameLevel,
          dateOptions: [...ranked.filter(o => o.cost < 1.1).slice(0, split ? 3 : 4), ...(split ? [best.instead!] : []), ...(older ? [older] : [])].filter((o, i, all) => all.findIndex(x => x.iso === o.iso && x.precision === o.precision) === i).map(o => ({ iso: o.iso, precision: o.precision })),
          nameOptions: (marked ? named : names).filter((n, i, all) => all.findIndex(x => same(x.name.antigens, n.name.antigens)) === i).slice(0, 4).map(n => ({ label: n.name.label, antigens: n.name.antigens })),
          rawDates: [...new Set([...(recovered ? [recovered] : []), ...row.date.map(d => dateLine(d.s))])], rawVaccine: cleaned(common(row.vaccine.map(v => v.s)) ?? '').join(' · '), notes,
          lot: common([...all.matchAll(/(?:lot|ch)[.:]*\s*([A-Z0-9][A-Z0-9-]{4,})/gi)].map(m => m[1])), exp, ...(isCopied(all) ? { copied: true } : {}),
          box: { row: row.rowBox, date: row.dateBox, vaccine: row.vaccineBox },
        })
        if (mixed && known) for (const x of seen(top.name.antigens)) sections.add(x)
      })
    })
    // read column by column, but easier to compare in order of time
    if (tables.some(t => t.loose)) entries.push(...entries.splice(entries.findIndex(e => e.page === pn)).sort((a, b) => a.dose.dates[0].localeCompare(b.dose.dates[0])))
  })
  return { person, entries, sections: SECTIONS.filter(s => sections.has(s)), blurred, empty, loose }
}

