/** Rows the booklet itself says are no vaccination, and dates the reader must not quietly change. Invented readings only. */
import { expect, test } from 'vitest'
import { NAMES } from '../src/data/products.ts'
import { analyse, FACTS, type Facts } from '../src/engine/index.ts'
import { parseBooklet, type RawPage, type RawRow } from '../src/reader/parse.ts'

const box = { x: 0, y: 0, w: 10, h: 10 }, look = (s: string) => ({ s, c: 0.5 })
const row = (dates: string | string[], names: string | string[], notes: string[] = []): RawRow => ({ date: [dates].flat().map(look), vaccine: [names].flat().map(look), notes, sharp: 0.8, dateBox: box, vaccineBox: box, rowBox: box })
const page = (title: string, rows: RawRow[]): RawPage => ({ width: 100, height: 100, angle: 0, crisp: 0.8, ms: 1, passes: 1, tables: [{ title, pitch: 10, x: 0, y: 0, rows }], person: {}, lines: [] })
const read = (p: RawPage, birth = '1980-04-12') => parseBooklet([p], '2026-12-05', birth).entries
const DTP = 'Diphtherie, Tetanus, Pertussis, Polio', MMR = 'Masern, Mumps, Röteln', TBE = 'Frühsommer-Meningoenzephalitis (FSME)', OTHER = 'Andere Impfungen'
const twice = (s: string) => [s, s]

test('a row marked as a mistake counts as nothing; the vaccine it names stays an alternative', () => {
  const [e] = read(page(DTP, [row(twice('14.05.2009'), twice('Boostrix ¦ Irrtum - falsche Person K.B.'))]))
  expect(e.dose.antigens).toEqual([])
  expect(e.nameLevel).toBe('check')
  expect(e.dose.others?.[0]).toEqual({ label: 'Boostrix', antigens: ['D', 'T', 'P'] })
  expect(e.dose.label).toContain('Irrtum')
  expect(e.notes).toContain('Irrtum - falsche Person K.B.')
})

test('"not given", in German, French and Italian, also in the margin', () => {
  for (const [title, vaccine, notes] of [
    [TBE, 'FSME-Immun ¦ nicht verabreicht - Pat. krank', []],
    [DTP, 'Boostrix ¦ non administré, patient malade', []],
    [DTP, 'Boostrix ¦ annullato', []],
    [DTP, 'Boostrix', ['storniert']],
  ] as const) {
    const [e] = read(page(title, [row(twice('03.04.2020'), twice(vaccine), [...notes])]))
    expect(e.dose.antigens, vaccine + notes).toEqual([])
    expect(e.nameLevel).toBe('check')
  }
})

test('a page for one disease does not turn a crossed-out row into its usual vaccine', () => {
  const [e] = read(page(TBE, [row(twice('2020'), twice('nicht verabreicht - Pat. krank'))]))
  expect(e.dose.antigens).toEqual([])
})

test('immunoglobulin alone is no vaccination and offers none', () => {
  for (const s of ['Tetanus-Immunglobulin ¦ 250 IE (Tetagam)', 'Tetanus-lmmunglobulin 250 IE', 'Tetagam 250 IE - Schnittverletzung']) {
    const [e] = read(page(DTP, [row(twice('05.07.1989'), twice(s))]))
    expect([e.dose.antigens, e.dose.others, e.nameLevel], s).toEqual([[], undefined, 'check'])
  }
})

test('immunoglobulin next to a vaccine: the vaccine counts, and somebody looks', () => {
  const [e] = read(page(DTP, [row(twice('05.07.1989'), twice('Td-pur + Tetagam 250 IE'))]))
  expect(e.dose.antigens).toEqual(['D', 'T'])
  expect(e.nameLevel).toBe('check')
})

test('a test result and the advice that follows are no dose, not even on the MMR page', () => {
  const [e, f] = read(page(MMR, [row(twice('09.2019'), twice('Masern-IgG positiv')), row(twice('09.2019'), ['Röteln-lgG negativ ¦ → MMR impfen', 'Röteln-IgG negativ ¦ → MMR impfen'])]))
  expect([e.dose.antigens, e.nameLevel]).toEqual([[], 'check'])
  expect([f.dose.antigens, f.nameLevel]).toEqual([[], 'check'])
  expect(f.dose.others?.map(o => o.antigens)).toEqual([['M', 'Mu', 'R']])
  const [g] = read(page('Hepatitis B', [row(twice('04.10.1995'), twice('Anti-HBs 312 IE/L ¦ Titerkontrolle - geschützt'))]))
  expect(g.dose.antigens).toEqual([])
})

test('a reminder or "Rappel" next to a given dose changes nothing', () => {
  for (const s of ['Boostrix ¦ Prochain rappel : dT 2036', 'Boostrix ¦ nächste Impfung 2036', 'Boostrix ¦ Rappel', 'Boostrix ¦ Booster']) {
    const [e] = read(page(DTP, [row(['14.9.2016', '14.9.2016', '14.9.2016'], twice(s))]))
    expect([e.dose.antigens, e.dateLevel, e.nameLevel], s).toEqual([['D', 'T', 'P'], 'sure', 'sure'])
  }
})

test('Triviraten is measles, mumps and rubella', () => {
  expect(NAMES.filter(n => n.key === 'triviraten').map(n => n.antigens)).toEqual([['M', 'Mu', 'R']])
  const [e] = read(page(MMR, [row(twice('12.09.1985'), twice('Triviraten'))]), '1961-10-09')
  expect(e.dose.antigens).toEqual(['M', 'Mu', 'R'])
})

test('a vaccine that did not exist yet does not silently change a clear date', () => {
  const [e] = read(page(OTHER, [row(['12.11.2003', '12.11.2003', '12.11.2003'], twice('Gardasil'))]), '1990-03-01')
  expect(e.dateLevel).not.toBe('sure')
  expect(e.dose.dates).toContain('2003-11-12')
  expect(e.dateOptions.map(o => o.iso)).toContain('2003-11-12')
  const [f] = read(page(OTHER, [row(['12.11.2008', '12.11.2008', '12.11.2008'], twice('Gardasil'))]), '1990-03-01')
  expect([f.dose.dates, f.dateLevel]).toEqual([['2008-11-12'], 'sure'])
})

test('the result says when a crossed-out dose decides it', () => {
  const healthy: Facts = { ...Object.fromEntries(FACTS.map(f => [f.id, 'no'])), ticks: 'yes', chickenpox: 'yes' }
  const child = ['3.5.1986', '5.7.1986', '6.9.1986', '8.9.1987', '1.6.1992'].map(d => row([d, d, d], twice('DiTePer Polio')))
  const result = (last: string) => {
    const doses = read(page(DTP, [...child, row(['12.6.2001', '12.6.2001'], twice('dT')), row(['10.3.2020', '10.3.2020'], twice(last))]), '1986-03-01').map(e => e.dose)
    return { last: doses.at(-1)!, dtp: analyse({ birth: '1986-03-01', pharmacy: 'ZH', visit: '2026-12-05', record: 'booklet', facts: healthy, doses }).groups.find(g => g.group === 'dtp')! }
  }
  const struck = result('Boostrix ¦ Irrtum - falsche Person')
  expect(struck.dtp.doubts.map(d => d.doseId)).toEqual([struck.last.id])
  expect(new Set(struck.dtp.doubts[0].branches.map(b => b.status))).toEqual(new Set(['booster', 'ok']))
  expect(result('Boostrix').dtp.doubts).toEqual([])
})
