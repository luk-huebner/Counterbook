/** From raw readings to booklet entries. Says how sure it is; never fills a gap with a guess. */
import places from '../data/generated/places.json' with { type: 'json' }
import { CHOICES, NAMES, plain, strict, type VaccineName } from '../data/products.ts'
import { addDays, daysBetween, daysIn, iso, max, min, parts, type Iso } from '../engine/dates.ts'
import { CANTONS, SECTIONS, type Antigen, type Canton, type Dose, type Section } from '../engine/types.ts'
import { dateLike, dateLine, dateOptions, forgetDates, inOrder, usesSlashes, type DateOption } from './dates.ts'
import { gridDate, gridTable } from './grid.ts'

// ---- what the reader program returns
export interface Look { s: string; c: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface RawRow { date: Look[]; vaccine: Look[]; notes: string[]; sharp: number; dateBox: Box; vaccineBox: Box; rowBox: Box
  /** only for dates outside a table: what stands to their left (`vaccine` is what stands to their right) */ left?: Look[]; leftBox?: Box; leftRowBox?: Box; /** on the same line, farther away */ farLeft?: Look[]; farRight?: Look[] }
export interface RawPage {
  width: number; height: number; /** clockwise turn in degrees that made the photo upright and level */ angle: number; /** 0.6 and more in good photos, below 0.45 when out of focus */ crisp: number; ms: number; passes: number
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
export interface PersonRead { name: string; firstName: string; birth: Iso[]; birthLevel: Level; sex?: 'f' | 'm'; residence?: Canton; place?: string; placeLevel: Level; address?: string; allergies?: string; remarks?: string; boxes: Partial<Record<string, { page: number; box: Box }>> }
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
  const list = (places as unknown as Place[]).filter(p => p[0] === zip).map(p => ({ label: `${p[0]} ${p[1]}`, canton: p[2], score: town ? 1 - distance(town, plain(p[1]), true) / Math.max(town.length, plain(p[1]).length) : 0.5 }))
  return list.sort((a, b) => b.score - a.score)[0]
}

/** A handwritten capital is often read as a small letter. Family names such as "von Arx" keep theirs. */
const capital = (s: string, family = false) => (family && /^(von|vom|van|zu|zum|zur|af|de|du|des|di|da|del|della|la|le) /i.test(s) ? s : s.replace(/^\p{Ll}/u, c => c.toUpperCase()))

function personOf(p: RawPage['person'], page: number, visit: Iso): PersonRead {
  const text = (k: keyof RawPage['person']) => (p[k]?.readings ?? []).map(r => r.s.replace(/ ¦ /g, ' ').replace(/\s*-\s*/g, '-').trim()).filter(Boolean)
  const births = (p.birth?.readings ?? []).map(r => r.s)
  const options = dateOptions(births, `${parts(visit)[0] - 112}-01-01`, visit, usesSlashes(births)).filter(o => o.precision === 'day')
  const keep = options.filter(o => o.cost <= options[0].cost + 0.3).slice(0, 3)
  const towns = text('address2').map(findPlace).filter(x => !!x).sort((a, b) => b.score - a.score), place = towns[0]
  const sexes = text('sex').map(s => s.toLowerCase().replace(/[^a-zäé]/g, ''))
  const sex = sexes.some(s => ['m', 'männlich', 'masculin', 'masch'].includes(s)) ? 'm' : sexes.some(s => ['w', 'f', 'weiblich', 'féminin', 'femm'].includes(s)) ? 'f' : undefined
  const boxes: PersonRead['boxes'] = {}
  for (const [k, v] of Object.entries(p)) if (v) boxes[k] = { page, box: v.box }
  return {
    name: capital(common(text('name')) ?? '', true), firstName: capital(common(text('firstName')) ?? ''), birth: keep.map(o => o.iso),
    birthLevel: !keep.length ? 'unclear' : keep.length > 1 || keep[0].cost > 0.6 ? 'check' : 'sure',
    sex, address: common(text('address')), allergies: common(text('allergies')), remarks: common(text('remarks')),
    place: place?.label, residence: place && CANTONS.includes(place.canton) ? place.canton : undefined, placeLevel: !place ? 'unclear' : place.score < 0.65 ? 'check' : 'sure', boxes,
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
  return { name: '', firstName: '', birth: keep.map(o => o.iso), birthLevel: 'check', placeLevel: 'unclear', boxes: {} }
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
export function parseBooklet(pages: RawPage[], visit: Iso, birthGiven?: Iso): Reading {
  const pi = pages.findIndex(p => p.person?.birth || p.person?.name)
  const person = pi >= 0 ? personOf(pages[pi].person, pi, visit) : birthFromLines(pages, visit)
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
    const soft = page.crisp > 0 && page.crisp < 0.5 // nothing on an unsharp photo counts as certain
    if (soft) blurred.push(pn)
    tables.forEach((table, tn) => {
      const section = sectionOf(table.title)
      const mixed = table.loose || holdsAll(table.title)
      if (!mixed) sections.add(section)
      const slash = usesSlashes(table.rows.flatMap(r => r.date.map(d => d.s)))
      const work = table.rows.map(row => {
        const texts = row.vaccine.map(v => v.s), all = texts.join(' ¦ '), lines = [...new Set(all.split(' ¦ '))]
        const names = nameOptions(texts, section)
        const top = names[0], antigens = top?.name.antigens ?? []
        const e = all.match(/EXP[.:]*\s*(\d{2})[./](\d{4})/i), exp = e && +e[1] >= 1 && +e[1] <= 12 ? iso(+e[2], +e[1], daysIn(+e[2], +e[1])) : undefined
        const s = all.match(/(?:grippe|influenza)\s*(20\d\d)\s*\/\s*(\d\d)/i), seasonStart = s ? +s[1] : undefined
        const options = dateOptions(row.date.map(d => d.s), earliest, visit, slash).map(o => {
          let cost = o.cost
          if (exp && o.iso > exp) cost += 1
          else if (exp && o.precision === 'day' && daysBetween(o.iso, exp) > 5 * 366) cost += 0.6
          if (seasonStart && o.precision === 'day' && (o.iso < iso(seasonStart, 8, 1) || o.iso > iso(seasonStart + 1, 7, 31))) cost += 0.8
          if (antigens.some(a => EARLIEST[a] && o.iso < EARLIEST[a]!)) cost += 0.8
          return { ...o, cost }
        }).sort((a, b) => a.cost - b.cost)
        return { row, names, options, exp, lines, all }
      })
      const totals = !table.loose || ordered(work.map(w => w.options)) ? inOrder(work.map(w => w.options)) : work.map(w => w.options.map(o => o.cost))
      work.forEach(({ row, names, options, exp, lines, all }, rn) => {
        const ranked = options.map((o, i) => ({ ...o, total: totals[rn][i] })).sort((a, b) => a.total - b.total)
        const id = `p${pn}t${tn}r${rn}`
        const smudged = !soft && (sharps.length >= 3 ? row.sharp < usual * 0.75 : row.sharp < 0.45)
        const best = ranked[0], close = best ? ranked.filter(o => o.cost < 1.1 && (o.total <= best.total + 0.36 || (o.precision === 'day' && !!best.oneMore?.includes(o.iso)))).slice(0, 4) : []
        const split = !!best?.instead && best.against >= 2 && best.against >= row.date.length * 0.2
        let dateLevel: Level = !best || best.cost >= 1.1 ? 'unclear' : close.length > 1 || best.cost > 0.66 || soft || split || impossible(row.date.map(d => d.s), earliest, visit) ? 'check' : 'sure'
        // a rebuilt row has one reading only: certain only if the recogniser was
        if (table.grid && dateLevel === 'sure' && row.date.some(d => d.c < 1)) dateLevel = 'check'
        let dates: Iso[] = [], precision: Dose['precision'] = 'day'
        if (best && smudged) {
          // Part of the date is not legible. Month and year count only if nearly all looks agree on them.
          const month = best.iso.slice(0, 7)
          const agree = best.precision === 'day' && row.date.map(d => dateLine(d.s)).filter(s => s.includes(month.slice(2, 4)) && s.replace(/\D/g, '').includes(month.slice(5))).length >= row.date.length * 0.6
          dateLevel = 'unclear'
          if (agree) { precision = 'month'; dates = spread({ iso: best.iso, precision: 'month' }) } else { precision = 'year'; dates = spread({ iso: best.iso, precision: 'year' }) }
        } else if (best && dateLevel !== 'unclear') {
          precision = best.precision
          dates = [...new Set([...spread(best), ...[...close.slice(1), ...(split ? [best.instead!] : [])].filter(o => o.precision === best.precision || best.precision === 'day').map(o => o.iso)])]
        }
        if (!dates.length) {
          // Nothing legible: all that is known is what stands above and below.
          const before = entries.filter(x => x.id.startsWith(`p${pn}t${tn}`) && x.dateLevel === 'sure').at(-1)?.dose.dates[0]
          const next = work.slice(rn + 1).map((w, i) => ({ w, t: totals[rn + 1 + i] })).find(x => x.w.options.length)?.w.options[0]?.iso
          const a = max(earliest, before ?? earliest), b = next && next > a ? next : visit
          precision = 'range'; dates = [addDays(a, Math.floor(daysBetween(a, b) / 2)), a, b]
        }

        const top = names[0], known = !!top && top.score >= 0.62
        const rivals = known ? rivalsOf(names).slice(0, 3).map(r => ({ label: r.name.label, antigens: r.name.antigens })) : []
        // On a page for one disease an illegible name still has an obvious meaning; it only has to be checked.
        const onlyOne = !known && (section === 'mmr' || section === 'tbe')
        const nameLevel: Level = onlyOne ? 'check' : !known ? 'unclear' : rivals.length || top.score < 0.72 || (soft && !top.exact) || (table.grid && row.vaccine.some(v => v.c < 1) && !top.exact) ? 'check' : 'sure'
        const guess = choice(UNKNOWN[section][0])
        const written = known ? row.vaccine.flatMap(v => cleaned(v.s)).find(l => strict(l) === top.name.text) : undefined
        const often = (list: string[]) => { const c = common(list.map(x => x.trim()).filter(x => /[\wа-я]/i.test(x))); return c ? [c] : [] }
        const notes = [...new Set([...often(row.date.flatMap(d => d.s.split(' ¦ ').slice(1))), ...often(row.vaccine.flatMap(v => v.s.split(' ¦ ')).filter(l => /^\s*(\d|[lI])\s?[./]?\s?$|\b\d\s?x\b|booster|auffrisch|rappel|reise|voyage|recopi/i.test(l) && l.length < 30))])].filter(x => plain(x) !== top?.name.key)
        entries.push({
          id, page: pn, section,
          dose: {
            id, dates, precision, antigens: known ? top.name.antigens : onlyOne ? guess.antigens : [], label: known ? (top.name.brand || written?.toLowerCase() === top.name.label.toLowerCase() ? top.name.label : written?.replace(/\s+/g, ' ') ?? top.name.label) : onlyOne ? guess.label : cleaned(all)[0] ?? '?',
            ...(known ? (rivals.length ? { others: rivals } : {}) : { others: UNKNOWN[section].slice(onlyOne ? 1 : 0).map(choice) }),
            ...(isReported([...lines, ...row.date.flatMap(d => d.s.split(' ¦ ').slice(1)), ...row.notes]) ? { reported: true } : {}),
          },
          dateLevel, nameLevel,
          dateOptions: [...ranked.filter(o => o.cost < 1.1).slice(0, split ? 3 : 4), ...(split ? [best.instead!] : [])].filter((o, i, all) => all.findIndex(x => x.iso === o.iso && x.precision === o.precision) === i).map(o => ({ iso: o.iso, precision: o.precision })),
          nameOptions: names.filter((n, i) => names.findIndex(x => same(x.name.antigens, n.name.antigens)) === i).slice(0, 4).map(n => ({ label: n.name.label, antigens: n.name.antigens })),
          rawDates: [...new Set(row.date.map(d => dateLine(d.s)))], rawVaccine: cleaned(common(row.vaccine.map(v => v.s)) ?? '').join(' · '), notes,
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

