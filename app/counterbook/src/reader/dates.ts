/**
 * Turns several readings of one handwritten date into ranked candidates.
 * Every date the person could have is compared with every reading; typical slips of the recogniser
 * (a slanted 1 read as "/", a lost dot, 1 and 7) cost little, everything else costs a lot.
 */
import { daysIn, iso, parts, type Iso } from '../engine/dates.ts'

export type Precision = 'day' | 'month' | 'year'
export interface DateOption { iso: Iso; precision: Precision; cost: number; /** looks that clearly say something else, and what they say */ against: number; instead?: { iso: Iso; precision: Precision }; /** the same date with one more 1 (5.1. and 5.11.), if some looks fit that better */ oneMore?: Iso[] }

const CAP = 1.2 // one reading can never say more than this against a date
const PAIR: Record<string, number> = {}
const pair = (a: string, truth: string, c: number) => { for (const x of a) PAIR[x + truth] = c }
pair('Il|!i', '1', 0.1); pair('JГ)]T', '1', 0.3); pair('L', '1', 0.25); pair('7', '1', 0.4); pair('4', '1', 0.6)
pair('OoQD', '0', 0.1); pair('C()', '0', 0.4); pair('6', '0', 0.5); pair('98', '0', 0.6)
pair('Zz', '2', 0.2); pair('7', '2', 0.5); pair('?', '2', 0.4)
pair('85э', '3', 0.6); pair('A', '4', 0.2); pair('9', '4', 0.5); pair('1', '4', 0.7)
pair('Ss', '5', 0.2); pair('63', '5', 0.6)
pair('bG', '6', 0.2); pair('0', '6', 0.5); pair('85', '6', 0.6)
pair('1', '7', 0.4); pair('T?', '7', 0.4); pair('2', '7', 0.5)
pair('B&', '8', 0.2); pair('3069', '8', 0.6)
pair('gq', '9', 0.2); pair('b', '9', 0.5); pair('47', '9', 0.5); pair('0', '9', 0.6)
pair(',·:', '.', 0.05); pair('-–', '.', 0.1); pair(' ', '.', 0.15)

const swap = (r: string, t: string, slash: number) => (r === t ? 0 : t === '.' && r === '/' ? slash : t === '1' && r === '/' ? 0.2 : PAIR[r + t] ?? 1)
const lost = (t: string) => (t === '.' ? 0.3 : t === '1' ? 0.6 : 0.9)
const extra = (r: string) => (/[\s'’`_]/.test(r) ? 0.1 : /[.,\-/·:]/.test(r) ? 0.3 : 0.9)

type Line = number[]
/** One more character of the truth against the whole reading (edit distance, row by row). */
function push(row: Line, r: string, t: string, slash: number): Line {
  const out = [row[0] + lost(t)]
  for (let i = 1; i <= r.length; i++) out.push(Math.min(row[i - 1] + swap(r[i - 1], t, slash), row[i] + lost(t), out[i - 1] + extra(r[i - 1])))
  return out
}
const word = (row: Line, r: string, w: string, slash: number) => { for (const c of w) row = push(row, r, c, slash); return row }
const low = (row: Line) => Math.min(...row)
const two = (n: number) => String(n).padStart(2, '0')

/** Cost of all dates between two days for one reading, leaving out what is far off. Key: date|precision|style. */
function against(r: string, from: Iso, to: Iso, slash: number): Map<string, number> {
  const out = new Map<string, number>(), put = (k: string, c: number) => { if (c < CAP && c < (out.get(k) ?? CAP)) out.set(k, c) }
  const [y0] = parts(from), [y1] = parts(to)
  const years: [string, number, string][] = []
  for (let y = y0; y <= y1; y++) years.push([String(y), y, 'l'], [two(y % 100), y, 's'])
  const start: Line = [0]
  for (const c of r) start.push(start[start.length - 1] + extra(c))
  for (const [s, y, st] of years) if (st === 'l') put(`${iso(y, 1, 1)}|year|y`, word(start, r, s, slash)[r.length])
  const months = (row: Line, head: string, day: number, dayStyle: string) => {
    for (let m = 1; m <= 12; m++) for (const ms of m < 10 ? [String(m), two(m)] : [String(m)]) {
      const afterM = word(row, r, ms, slash)
      if (low(afterM) >= CAP) continue
      const sep = push(afterM, r, '.', slash)
      if (low(sep) >= CAP) continue
      for (const [s, y, st] of years) {
        if (day && day > daysIn(y, m)) continue
        if (!day && st === 's') continue
        const c = word(sep, r, s, slash)[r.length]
        // 03.4.81 mixes two habits, so it is a little less likely
        const mixed = day && day < 10 && m < 10 && (dayStyle === 'p') !== (ms.length === 2) ? 0.25 : 0
        const d = iso(y, m, day || 1)
        if (day ? d >= from && d <= to : y > y0 || m >= parts(from)[1]) put(`${d}|${head}|${dayStyle}${ms.length}${st}`, c + mixed + (day ? 0 : 0.15))
      }
    }
  }
  months(start, 'month', 0, '-')
  for (let d = 1; d <= 31; d++) for (const ds of d < 10 ? [String(d), two(d)] : [String(d)]) {
    const row = word(start, r, ds, slash)
    if (low(row) >= CAP) continue
    const sep = push(row, r, '.', slash)
    if (low(sep) < CAP) months(sep, 'day', d, d < 10 ? (ds.length === 2 ? 'p' : 'n') : 'x')
  }
  return out
}

const MONTHS = ['januar jan janvier janv gennaio gen january', 'februar feb fevrier fevr fev febbraio february', 'marz mar mrz maerz mars marzo march', 'april apr avril avr aprile', 'mai may maggio mag', 'juni jun juin giugno giu june', 'juli jul juillet juil luglio lug july', 'august aug aout agosto ago', 'september sept sep septembre settembre sett set', 'oktober okt octobre oct ottobre ott october', 'november nov novembre', 'dezember dez decembre dec dicembre dic december'].map(x => x.split(' '))
const slips = (a: string, b: string) => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const out = [i]; for (let j = 1; j <= b.length; j++) out.push(Math.min(row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), row[j] + 1, out[j - 1] + 1)); row = out } return row[b.length] }
/** "Okt." → 10. One wrong letter is forgiven if no other month comes as close ("Jumi" stays open). */
function monthOf(word: string): number | undefined {
  const w = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/0/g, 'o').replace(/1/g, 'i')
  if (w.length < 3) return
  const d = MONTHS.map(m => Math.min(...m.map(x => slips(w, x)))), best = Math.min(...d)
  return best === 0 || (best === 1 && w.length > 3 && d.filter(x => x === best).length === 1) ? d.indexOf(best) + 1 : undefined
}
const DAY_MONTH = /^(\d{1,2})[.,]\s*(\d{1,2})([.,])?$/
export const standaloneYear = (s: string) => /^(?:19|20)\d{2}$/.test(s.trim())
export const unfinishedDate = (s: string) => {
  const m = s.trim().match(DAY_MONTH)
  return m && m[3] && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12 ? `${+m[1]}.${+m[2]}` : undefined
}

/** Read the first line, plus a separate year when the date is written across two lines. */
export const dateLine = (s: string) => {
  const [first, second] = s.split(' ¦ ', 2).map(line => line.trim())
  const dayMonth = first.match(DAY_MONTH)
  if (dayMonth && second && standaloneYear(second)) {
    const [, day, month] = dayMonth
    return +month >= 1 && +month <= 12 && +day >= 1 && +day <= daysIn(+second, +month) ? `${day}.${month}.${second}` : ''
  }
  const l = first.replace(/\s+/g, ' ').replace(/[.,]$/, '')
  const i = l.match(/^\W*((?:19|20)\d\d)\s?[-–]\s?(\d\d)\s?[-–]\s?(\d\d)\W*$/)
  if (i) return `${i[3]}.${i[2]}.${i[1]}`
  const w = l.match(/^\W*(?:([0-3Il|]?[\dOIl|])\s?[.,]?\s?)?([\p{L}01]{3,10})[.,]?\s?((?:19|20)?\d\d)\W*$/u), m = w && monthOf(w[2])
  return m ? `${w[1] ? w[1] + '.' : ''}${m}.${w[3]}` : l
}
export const dateLike = (s: string) => (s.match(/[0-9]/g) ?? []).length >= 2 && s.length <= 14

const known = new Map<string, DateOption[]>()
/** All plausible dates for one cell, cheapest first. */
export function dateOptions(readings: string[], from: Iso, to: Iso, slashHabit: boolean): DateOption[] {
  const key = [from, to, slashHabit, ...readings].join('|')
  let r = known.get(key)
  if (!r) { if (known.size > 500) known.clear(); known.set(key, r = rankDates(readings, from, to, slashHabit)) }
  return r
}
/** Nothing about a person may survive in memory after "new person". */
export const forgetDates = () => known.clear()

function rankDates(readings: string[], from: Iso, to: Iso, slashHabit: boolean): DateOption[] {
  const lines = readings.flatMap(reading => {
    const normalized = dateLine(reading)
    const first = reading.split(' ¦ ', 1)[0]
    return unfinishedDate(first) && !/^\d{1,2}\.\d{1,2}\.(?:19|20)\d{2}$/.test(normalized) ? [] : [normalized]
  }).filter(dateLike)
  if (!lines.length) return []
  const count = new Map<string, number>()
  for (const l of lines) count.set(l, (count.get(l) ?? 0) + 1)
  const total = new Map<string, number>()
  const runs = [...count].map(([r, n]) => ({ n, map: against(r, from, to, slashHabit ? 0.1 : 0.8) }))
  const keys = new Set(runs.flatMap(r => [...r.map.keys()]))
  for (const k of keys) total.set(k, runs.reduce((s, r) => s + r.n * (r.map.get(k) ?? CAP), 0) / lines.length)
  const best = new Map<string, DateOption>()
  for (const [k, cost] of total) {
    const [d, precision] = k.split('|') as [Iso, Precision], id = `${d}|${precision}`
    if (cost < (best.get(id)?.cost ?? Infinity)) best.set(id, { iso: d, precision, cost, against: 0 })
  }
  const ranked = [...best.values()].sort((a, b) => a.cost - b.cost).slice(0, 14)
  // Seven looks without and two looks with one more digit: the two may be right, a digit is lost more easily than invented.
  for (const { n, map } of runs) {
    let top = '', least = CAP
    for (const [k, c] of map) if (c < least) { least = c; top = k }
    if (!top) continue
    const mine = new Map<string, number>()
    for (const [k, c] of map) { const id = k.slice(0, k.lastIndexOf('|')); if (c < (mine.get(id) ?? CAP)) mine.set(id, c) }
    const [d, precision] = top.split('|') as [Iso, Precision]
    for (const o of ranked) if ((mine.get(`${o.iso}|${o.precision}`) ?? CAP) - least >= 0.6) { o.against += n; o.instead ??= { iso: d, precision } }
  }
  // A slanted 1 is easily taken for a slash or not seen at all, so 5.1. may be 5.11. even if most looks say 5.1.
  const cost = (map: Map<string, number>, o: DateOption) => Math.min(CAP, ...['n', 'p', 'x'].flatMap(d => ['1l', '2l', '1s', '2s'].map(m => map.get(`${o.iso}|${o.precision}|${d}${m}`) ?? CAP)))
  for (const a of ranked) for (const b of ranked) {
    if (a.precision !== 'day' || b.precision !== 'day' || !oneMore(a.iso, b.iso)) continue
    if (runs.reduce((n, r) => n + (cost(r.map, b) < cost(r.map, a) - 0.05 ? r.n : 0), 0) >= Math.max(2, lines.length * 0.15)) (a.oneMore ??= []).push(b.iso)
  }
  return ranked
}
/** Is b the date a with one more 1 in the day or the month? */
const oneMore = (a: Iso, b: Iso) => {
  const [y, m, d] = parts(a), [y2, m2, d2] = parts(b), more = (s: number, t: number) => String(t) === `1${s}` || String(t) === `${s}1`
  return y === y2 && ((m === m2 && more(d, d2)) || (d === d2 && more(m, m2)))
}

/** Does this writer separate with slashes (12/6/21)? Then a slash is not a slanted 1. */
export const usesSlashes = (all: string[]) => {
  const l = all.map(dateLine).filter(dateLike)
  return l.length > 0 && l.filter(s => (s.match(/\//g) ?? []).length === 2 && !s.includes('.')).length > l.length * 0.5
}

/** Entries are usually written one below the other. Returns, for every row and option, the cost of the best whole column that contains it. */
export function inOrder(rows: DateOption[][]): number[][] {
  const end = (o: DateOption) => (o.precision === 'year' ? `${o.iso.slice(0, 4)}-12-31` : o.precision === 'month' ? `${o.iso.slice(0, 7)}-31` : o.iso)
  const step = (a: DateOption, b: DateOption) => (end(b) >= a.iso ? 0 : b.iso.slice(0, 7) === a.iso.slice(0, 7) ? 0.1 : 0.45)
  const pass = (list: DateOption[][], cost: (a: DateOption, b: DateOption) => number) => {
    const out: number[][] = []
    let prev: { o: DateOption; c: number }[] | null = null
    for (const row of list) {
      const c = row.map(o => (prev ? Math.min(...prev.map(p => p.c + cost(p.o, o))) : 0))
      out.push(c)
      if (row.length) prev = row.map((o, i) => ({ o, c: c[i] + o.cost }))
    }
    return out
  }
  const fw = pass(rows, step), bw = pass([...rows].reverse(), (a, b) => step(b, a)).reverse()
  return rows.map((row, i) => row.map((o, j) => o.cost + fw[i][j] + bw[i][j]))
}
