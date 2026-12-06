import { addDays, addYears, ageAt, daysIn, iso, parts, validDate, type Iso } from '../engine/dates.ts'
import { analyse, applies, FACT, FACTS, type Antigen, type Canton, type Dose, type Facts, type GroupId, type Lang, type Person, type Result, type Section } from '../engine/index.ts'
import type { FactGroup } from '../engine/facts.ts'
import { SECTIONS } from '../engine/types.ts'
import { forgetReadings, parseBooklet, spread, type Entry, type RawPage, type Reading } from '../reader/parse.ts'
import { plans } from '../engine/plan.ts'
import type { Asked } from './ask.ts'
import { countryIn, type Trip } from './trip.ts'

export const TODAY: Iso = '2026-12-05'
export interface Photo { id: number; status: 'reading' | 'done' | 'failed'; blob?: Blob; view?: string; raw?: RawPage }
export interface Edit { dates?: Iso[]; precision?: Dose['precision']; label?: string; antigens?: Antigen[]; reported?: boolean; excluded?: boolean; confirmed?: boolean }
export interface PersonEdit { name?: string; firstName?: string; birth?: Iso; approx?: boolean; sex?: 'f' | 'm'; residence?: Canton }

export interface State {
  lang: Lang
  pharmacy: Canton
  visit: Iso
  screen: 'start' | 'sheet'
  record: 'booklet' | 'none'
  photos: Photo[]
  startedAt: number
  seconds?: number
  /** The pharmacist said that the booklet has no further pages. */
  complete: boolean
  /** The pharmacist checked the photos the reader flagged. */
  scansOk: boolean
  person: PersonEdit
  edits: Record<string, Edit>
  added: Dose[]
  facts: Facts
  /** Question groups answered with "yes" whose details are still being picked. */
  openGroups: FactGroup[]
  /** Illnesses that were named without their stage; their choices are shown opened. */
  expand: string[]
  /** Vaccines the person asked about. */
  focus: GroupId[]
  /** What the question box made of the last question. */
  asked?: { text: string; rest: string[]; outside: Asked['outside'] }
  /** Vaccinations the pharmacist took out of the plan. */
  skip: GroupId[]
  /** Given at this visit; the customer's phone can keep them. */
  given: GroupId[]
  /** Age, canton and health came from the customer's own profile. */
  intake?: boolean
  /** Health answers the customer gave in the profile and the pharmacist has not confirmed yet. */
  heard: string[]
  /** The pharmacist confirmed age and canton with the person. */
  personOk: boolean
  /** What the pharmacist checked and approved, as a fingerprint: a later change makes the approval lapse. */
  approved?: string
  /** A trip abroad: not asked yet, none planned, or where exactly, when and how. */
  trip?: Trip | 'no'
}

const remembered = <T extends string>(k: string, ok: (v: string) => boolean, other: T): T => { try { const v = localStorage.getItem(k); return v && ok(v) ? (v as T) : other } catch { return other } }
export const remember = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }

const person = (): Pick<State, 'screen' | 'record' | 'photos' | 'startedAt' | 'seconds' | 'complete' | 'scansOk' | 'person' | 'edits' | 'added' | 'facts' | 'openGroups' | 'expand' | 'focus' | 'asked' | 'skip' | 'given' | 'intake' | 'heard' | 'personOk' | 'approved' | 'trip'> =>
  ({ screen: 'start', record: 'none', photos: [], startedAt: 0, seconds: undefined, complete: false, scansOk: false, person: {}, edits: {}, added: [], facts: {}, openGroups: [], expand: [], focus: [], asked: undefined, skip: [], given: [], intake: undefined, heard: [], personOk: false, approved: undefined, trip: undefined })
export const initial = (): State => ({
  lang: remembered('lang', v => ['de', 'fr', 'en'].includes(v), navigator.language.startsWith('fr') ? 'fr' : navigator.language.startsWith('de') ? 'de' : 'en'),
  pharmacy: remembered('canton', v => /^[A-Z]{2}$/.test(v), 'ZH'), visit: TODAY, ...person(),
})

export type Action =
  | { do: 'set'; value: Partial<State> }
  | { do: 'photos'; photos: Photo[]; now: number }
  | { do: 'photo'; id: number; value: Partial<Photo>; now: number }
  | { do: 'drop'; id: number }
  | { do: 'person'; value: PersonEdit }
  | { do: 'edit'; id: string; value: Edit | null }
  | { do: 'add'; dose: Dose }
  | { do: 'removeAdded'; id: string }
  | { do: 'facts'; value: Facts }
  | { do: 'group'; group: FactGroup; answer: 'yes' | 'no' | 'clear' }
  | { do: 'allNo' }
  | { do: 'confirm'; ids: string[]; rest?: string[] }
  | { do: 'ask'; text: string; asked: Asked }
  | { do: 'skip'; group: GroupId }
  | { do: 'given'; group: GroupId }
  | { do: 'intake'; value: { birth: Iso; sex?: 'f' | 'm'; residence: Canton; facts: Facts; focus: GroupId[]; doses?: Dose[]; trip?: Trip; firstName?: string; name?: string } }
  | { do: 'new' }

export function reduce(s: State, a: Action): State {
  switch (a.do) {
    case 'set': return { ...s, ...a.value }
    case 'photos': return { ...s, screen: 'sheet', record: 'booklet', photos: [...s.photos, ...a.photos], personOk: false, scansOk: false, startedAt: a.now, seconds: undefined, complete: false }
    case 'photo': {
      const photos = s.photos.map(p => (p.id === a.id ? { ...p, ...a.value } : p))
      return { ...s, photos, scansOk: false, seconds: photos.every(p => p.status !== 'reading') ? s.seconds ?? (a.now - s.startedAt) / 1000 : undefined }
    }
    case 'drop': {
      const gone = s.photos.find(p => p.id === a.id)
      if (gone?.view) URL.revokeObjectURL(gone.view)
      return { ...s, photos: s.photos.filter(p => p.id !== a.id), personOk: false, scansOk: false }
    }
    case 'person': return { ...s, person: { ...s.person, ...a.value }, personOk: false }
    case 'edit': { const edits = { ...s.edits }; if (a.value) edits[a.id] = { ...edits[a.id], ...a.value }; else delete edits[a.id]; return { ...s, edits } }
    // whoever types entries from a booklet has the booklet; from memory it is none
    case 'add': return { ...s, added: [...s.added, a.dose], record: a.dose.reported ? s.record : 'booklet' }
    case 'removeAdded': {
      const edits = { ...s.edits }
      delete edits[a.id]
      return { ...s, edits, added: s.added.filter(d => d.id !== a.id) }
    }
    // an answer the pharmacist gives or changes is no longer only the customer's word
    case 'facts': return { ...s, facts: { ...s.facts, ...a.value }, heard: s.heard.filter(id => !(id in a.value)) }
    // "correct, nothing else": what was named stays, the rest of the group is a no
    case 'confirm': return { ...s, facts: { ...s.facts, ...Object.fromEntries((a.rest ?? []).filter(id => s.facts[id] === undefined).map(id => [id, 'no'])) }, heard: s.heard.filter(id => !a.ids.includes(id)) }
    case 'group': {
      const ids = FACTS.filter(f => questionGroup(f.id, f.group) === a.group).map(f => f.id), facts = { ...s.facts }
      for (const id of ids) { if (a.answer === 'no') facts[id] = 'no'; else delete facts[id] }
      return { ...s, facts, heard: s.heard.filter(id => !ids.includes(id)), openGroups: a.answer === 'yes' ? [...s.openGroups.filter(g => g !== a.group), a.group] : s.openGroups.filter(g => g !== a.group) }
    }
    case 'allNo': return { ...s, facts: allNo(s.facts, s.expand), openGroups: s.openGroups.filter(g => s.expand.some(f => FACT[f].group === g)) }
    case 'ask': {
      const q = a.asked, named = [...q.mentioned, ...q.unsure, ...Object.keys(q.facts).filter(f => q.facts[f] !== 'no' && FACT[f].group !== 'safety' && !OWN.includes(f))]
      // a stage that was already chosen stays when the illness is only named again
      const fresh = Object.fromEntries(Object.entries(q.facts).filter(([f, v]) => !(v === 'unknown' && s.facts[f] && s.facts[f] !== 'no')))
      let facts: Facts = { ...s.facts, ...fresh }
      for (const f of q.mentioned) if (facts[f] === 'no') delete facts[f]
      if (q.healthy) facts = allNo(facts, [...q.mentioned, ...q.unsure])
      return {
        ...s, screen: 'sheet', facts, personOk: q.birth || q.residence || q.sex || q.pharmacy ? false : s.personOk, record: s.photos.length ? 'booklet' : s.record, pharmacy: q.pharmacy ?? s.pharmacy,
        person: { ...s.person, ...(q.birth ? { birth: q.birth, approx: q.approx } : {}), ...(q.sex ? { sex: q.sex } : {}), ...(q.residence ? { residence: q.residence } : {}) },
        focus: q.focus.length ? q.focus : s.focus, expand: [...new Set([...s.expand, ...q.mentioned])],
        openGroups: [...new Set([...s.openGroups, ...named.map(f => FACT[f].group)])], asked: { text: a.text, rest: q.rest, outside: q.outside },
        // a trip named in the question opens the trip, with the country if one was named
        trip: q.outside.includes('travel') ? travelled(s.trip, a.text) : s.trip,
      }
    }
    case 'skip': return { ...s, skip: s.skip.includes(a.group) ? s.skip.filter(g => g !== a.group) : [...s.skip, a.group] }
    case 'given': return { ...s, given: s.given.includes(a.group) ? s.given.filter(g => g !== a.group) : [...s.given, a.group] }
    case 'intake': {
      const v = a.value, { facts, heard, unsure } = fromCustomer(v.facts)
      return {
        // with entries read from photos of the booklet, the person has a booklet; without, only what they remember
        ...s, ...person(), screen: 'sheet', record: v.doses?.some(d => d.photo !== undefined) ? 'booklet' : 'none', person: { birth: v.birth, approx: true, sex: v.sex, residence: v.residence, ...(v.firstName ? { firstName: v.firstName } : {}), ...(v.name ? { name: v.name } : {}) }, facts, focus: v.focus, added: v.doses ?? [], intake: true,
        heard, expand: unsure, openGroups: [...new Set(unsure.map(id => FACT[id].group))], ...(v.trip ? { trip: v.trip } : {}),
      }
    }
    case 'new': {
      for (const p of s.photos) if (p.view) URL.revokeObjectURL(p.view)
      cache = undefined; forgetReadings()
      return { ...s, ...person() }
    }
  }
}

const travelled = (old: State['trip'], text: string): Trip => {
  const trip = old && old !== 'no' ? old : { kinds: [] }
  return trip.country ? trip : { ...trip, ...(countryIn(text) ? { country: countryIn(text) } : {}) }
}

/**
 * What a customer's profile says about health, as the counter takes it: only what the person named, never a "no"
 * (the pharmacist asks), no safety question and none of the questions asked one by one at the counter.
 * A stage the person did not know stays open: an illness whose stages have no "unknown" is asked again.
 */
export function fromCustomer(said: Facts): { facts: Facts; heard: string[]; unsure: string[] } {
  const facts: Facts = {}, heard: string[] = [], unsure: string[] = []
  for (const [id, x] of Object.entries(said)) {
    const f = FACT[id]
    if (!x || x === 'no' || !f || f.group === 'safety' || OWN.includes(id)) continue
    heard.push(id)
    if (x === 'unknown') unsure.push(id)
    if (x !== 'unknown' || f.options.some(o => o.id === 'unknown')) facts[id] = x
  }
  return { facts, heard, unsure }
}

const allNo = (old: Facts, except: string[]): Facts => {
  const facts = { ...old }
  for (const f of FACTS) if (facts[f.id] === undefined && f.group !== 'safety' && !OWN.includes(f.id) && !except.includes(f.id)) facts[f.id] = 'no'
  return facts
}
/** Two questions stand alone because "no" is not the harmless answer. */
export const OWN = ['ticks', 'chickenpox', 'tetanusSaid']
export const questionGroup = (id: string, g: FactGroup): FactGroup | 'own' => (OWN.includes(id) ? 'own' : g)

// ---- dates typed by hand ------------------------------------------------------------------------------
export interface Typed { dates: Iso[]; precision: Dose['precision'] }
/** 14.03.1971, 3.1971, 1971, 14/3/71 */
export function typedDate(text: string, from: Iso, to: Iso): Typed | null {
  const t = text.trim().replace(/[\s/,-]+/g, '.').replace(/\.+/g, '.').replace(/\.$/, '').split('.').map(Number)
  if (!t.length || t.some(n => !Number.isInteger(n))) return null
  const year = (y: number) => { if (y >= 100) return y; const c = Math.floor(parts(to)[0] / 100) * 100; return c + y > parts(to)[0] ? c + y - 100 : c + y }
  if (t.length === 1 && t[0] >= 1900) { const d = spread({ iso: iso(t[0], 1, 1), precision: 'year' }).map(x => (x > to ? to : x < from ? from : x)); return t[0] >= parts(from)[0] && t[0] <= parts(to)[0] ? { dates: d, precision: 'year' } : null }
  if (t.length === 2 && t[0] >= 1 && t[0] <= 12) { const y = year(t[1]), a = iso(y, t[0], 1); return a.slice(0, 7) >= from.slice(0, 7) && a <= to ? { dates: spread({ iso: a, precision: 'month' }).map(x => (x > to ? to : x < from ? from : x)), precision: 'month' } : null }
  if (t.length === 3 && validDate(year(t[2]), t[1], t[0])) { const d = iso(year(t[2]), t[1], t[0]); return d >= from && d <= to ? { dates: [d], precision: 'day' } : null }
  return null
}
/** "55" or a date of birth. An age alone becomes a birthday half a year ago. */
export function typedBirth(text: string, visit: Iso): { birth: Iso; approx: boolean } | null {
  const age = text.trim().match(/^(\d{1,3})\s*(j|jahre|ans|years|y)?\.?$/i)
  if (age && +age[1] <= 115) return { birth: addDays(addYears(visit, -age[1]), -182), approx: true }
  const d = typedDate(text, `${parts(visit)[0] - 115}-01-01`, visit)
  return d && d.precision === 'day' ? { birth: d.dates[0], approx: false } : null
}
export { daysIn }

// ---- everything the screens show ---------------------------------------------------------------------------
export interface Row { id: string; dose: Dose; entry?: Entry; state: 'sure' | 'check' | 'unclear' | 'confirmed' | 'added' }
export interface View { reading?: Reading; name: string; firstName: string; birth?: Iso; approx: boolean; birthOptions: Iso[]; birthSure: boolean; sex?: 'f' | 'm'; residence?: Canton; residenceSure: boolean; age?: number; rows: Row[]; missing: Section[]; result?: Result; busy: boolean }

function editedDose(dose: Dose, edit?: Edit): Dose {
  if (!edit) return dose
  const { dates, precision, label, antigens, reported, excluded, confirmed } = edit
  return {
    ...dose,
    ...(dates ? { dates, precision: precision ?? 'day' } : {}),
    ...(antigens ? { antigens, label: label ?? dose.label, others: undefined } : {}),
    ...(reported !== undefined ? { reported } : {}),
    ...(excluded !== undefined ? { excluded } : {}),
    ...(confirmed ? { unsure: false } : {}),
  }
}

export function applyEdit(e: Entry, edit?: Edit): Row {
  const dose = editedDose(e.dose, edit)
  const dateLevel = edit?.dates ? 'sure' : e.dateLevel
  const nameLevel = edit?.antigens ? 'sure' : e.nameLevel
  const level = dateLevel === 'unclear' || nameLevel === 'unclear' ? 'unclear' : dateLevel === 'check' || nameLevel === 'check' ? 'check' : 'sure'
  return { id: e.id, dose, entry: e, state: level === 'sure' && (edit?.confirmed || edit?.dates || edit?.antigens) ? 'confirmed' : level }
}

/** Unknown rows are reviewable even when the rules have no alternative to simulate. */
export function needsReview({ state, dose }: Row): boolean {
  return !dose.excluded && (
    state === 'check' || state === 'unclear' || !!dose.unsure ||
    !dose.dates.length || !dose.antigens.length ||
    (dose.precision === 'day' && dose.dates.length > 1) ||
    (dose.photo !== undefined && !!dose.reported)
  )
}

let cache: { pages: RawPage[]; visit: Iso; birth?: Iso; reading: Reading } | undefined
/** Entries are named after their photo, so corrections survive when pages come and go. */
function read(photos: Photo[], visit: Iso, birth?: Iso): Reading {
  const done = photos.filter(p => p.raw), r = parseBooklet(done.map(p => p.raw!), visit, birth)
  return { ...r, entries: r.entries.map(e => { const id = e.id.replace(/^p\d+/, `photo${done[e.page].id}`); return { ...e, id, dose: { ...e.dose, id } } }) }
}
export function view(s: State): View {
  const pages = s.photos.flatMap(p => (p.raw ? [p.raw] : []))
  if (!cache || cache.visit !== s.visit || cache.birth !== s.person.birth || cache.pages.length !== pages.length || cache.pages.some((p, i) => p !== pages[i]))
    cache = { pages, visit: s.visit, birth: s.person.birth, reading: read(s.photos, s.visit, s.person.birth) }
  const r = pages.length ? cache.reading : undefined, p = r?.person
  const birth = s.person.birth ?? p?.birth[0], residence = s.person.residence ?? p?.residence, sex = s.person.sex ?? p?.sex
  const rows: Row[] = [...(r?.entries ?? []).map(e => applyEdit(e, s.edits[e.id])), ...s.added.map(d => {
    const edit = s.edits[d.id]
    return { id: d.id, dose: editedDose(d, edit), state: edit?.confirmed ? 'confirmed' as const : 'added' as const }
  })]
  const busy = s.photos.some(x => x.status === 'reading')
  const missing = s.photos.length > 0 && !s.complete ? SECTIONS.filter(x => !r?.sections.includes(x)) : []
  const who: Person | undefined = birth ? { birth, sex, residence, pharmacy: s.pharmacy, visit: s.visit, facts: s.facts, doses: rows.map(x => x.dose), record: s.record, missing } : undefined
  const result = who && !(busy && !rows.length) ? analyse(who) : undefined
  if (result && s.skip.length) result.plans = s.facts.acute === 'yes' ? [] : plans(result.groups.filter(g => !s.skip.includes(g.group)), s.visit).plans
  return {
    reading: r, name: s.person.name ?? p?.name ?? '', firstName: s.person.firstName ?? p?.firstName ?? '', birth, approx: !!s.person.approx, birthOptions: p?.birth ?? [], birthSure: !!s.person.birth || p?.birthLevel === 'sure',
    sex, residence, residenceSure: !!s.person.residence || p?.placeLevel === 'sure', age: birth ? ageAt(birth, s.visit) : undefined, rows, missing, busy, result,
  }
}
export { applies }
