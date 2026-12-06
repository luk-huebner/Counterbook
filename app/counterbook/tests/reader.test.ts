import { expect, test } from 'vitest'
import { dateLine } from '../src/reader/dates.ts'
import { parseBooklet, sectionOf, type RawPage, type RawRow } from '../src/reader/parse.ts'

/** Invented readings, as the recogniser delivers them: every cell is looked at several times. */
const box = { x: 0, y: 0, w: 10, h: 10 }, look = (s: string) => ({ s, c: 0.5 })
const row = (dates: string | string[], names: string | string[], sharp = 0.8): RawRow => ({ date: [dates].flat().map(look), vaccine: [names].flat().map(look), notes: [], sharp, dateBox: box, vaccineBox: box, rowBox: box })
const page = (title: string, rows: RawRow[], more: Partial<RawPage> = {}): RawPage => ({ width: 100, height: 100, angle: 0, crisp: 0.8, ms: 1, passes: 1, tables: [{ title, pitch: 10, x: 0, y: 0, rows }], person: {}, lines: [], ...more })
const read = (p: RawPage, birth = '1980-04-12') => parseBooklet([p], '2026-12-05', birth).entries
const DTP = 'Diphtherie, Tetanus, Pertussis, Polio', OTHER = 'Andere Impfungen'

test('a clear entry needs no check', () => {
  const [e] = read(page(DTP, [row(['14.9.2016', '14.9.2016', '14.9.2016'], ['Boostrix', 'Boostrix'])]))
  expect([e.dose.dates, e.dateLevel, e.nameLevel, e.dose.antigens.join()]).toEqual([['2016-09-14'], 'sure', 'sure', 'D,T,P'])
})
test('a slanted 1 and lost dots do not change the date', () => {
  expect(read(page(DTP, [row(['/4.9.2016', '14.92016', '14,9.2016'], 'Boostrix')]))[0].dose.dates[0]).toBe('2016-09-14')
})
test('a year written below the day and month stays with its vaccination row', () => {
  const readings = [
    row(['12.03. ¦ 1985', '12.03.1985', '12.03. ¦ 1985'], ['dT', 'dT']),
    row(['28.04. ¦ 1985', '28.04.1985', '28.04. ¦ 1985'], ['dT', 'dT']),
    row(['21.07. ¦ 2015', '21.07.2015', '21.07. ¦ 2015'], ['Boostrix Polio', 'Boostrix Polio']),
  ]
  const entries = read(page(DTP, readings))
  expect(entries.map(e => e.dose.dates[0])).toEqual(['1985-03-12', '1985-04-28', '2015-07-21'])
})
test('a split date needs a valid calendar day and a standalone year', () => {
  expect(dateLine('29.02. ¦ 2023')).toBe('')
  expect(dateLine('29.02. ¦ 2024')).toBe('29.02.2024')
  expect(dateLine('12.03. ¦ Verw. bis: 03/2017')).toBe('12.03')
  expect(dateLine('12.03.1985 ¦ 2019')).toBe('12.03.1985')
})
test('a year missed by the cell crop can be recovered from the same row on the page', () => {
  const r = {
    ...row(['10.10.', '10.10.', '2010'], 'dT'),
    dateBox: { x: 10, y: 20, w: 18, h: 10 },
    rowBox: { x: 10, y: 20, w: 60, h: 25 },
  }
  const digitLine = (s: string, x: number, y: number) => ({ ...look(s), x, y, w: 10, h: 6 })
  const first = digitLine('10.10.', 11, 25)
  const evidence = [first, digitLine('2019', 12, 36), digitLine('2020', 44, 36), digitLine('2018', 11, 50)]
  const [entry] = read(page(DTP, [r], { lines: evidence }))
  expect(entry.dose.dates).toEqual(['2019-10-10'])
  expect(entry.dateLevel).toBe('check')
  expect(entry.dateOptions).toEqual([{ iso: '2019-10-10', precision: 'day' }])
})
test('a partial day and month gets no guessed date or year borrowed from another row', () => {
  const r = {
    ...row('10.10.', 'dT'),
    dateBox: { x: 10, y: 20, w: 18, h: 10 },
    rowBox: { x: 10, y: 20, w: 60, h: 27 },
  }
  const next = { ...r, date: [look('2022')], dateBox: { ...r.dateBox, y: 32 } }
  const lines = [
    { ...look('10.10.'), x: 11, y: 25, w: 10, h: 6 },
    { ...look('2022'), x: 11, y: 35, w: 10, h: 6 },
    { ...look('2020'), x: 42, y: 30, w: 10, h: 6 },
  ]
  const [entry] = read(page(DTP, [r, next], { lines }))
  expect(entry.dateLevel).toBe('unclear')
  expect(entry.dateOptions).toEqual([])
})
test('two possible dates: both are kept and somebody has to look', () => {
  const [e] = read(page(DTP, [row(['1.4.2017', '7.4.2017', '1.4.2017', '7.4.2017'], 'dT')]))
  expect(e.dateLevel).toBe('check')
  expect(e.dose.dates).toEqual(expect.arrayContaining(['2017-04-01', '2017-04-07']))
})
test('a slanted 1 that most looks miss keeps the month open', () => {
  const [e] = read(page(DTP, [row(['5/.93', '51.93', '5/1.93', '5193', '5/.93', '5/193', '5/.93', '5/.93', '51.93'], 'DTP-Polio')]))
  expect(e.dateLevel).toBe('check')
  expect(e.dose.dates).toEqual(expect.arrayContaining(['1993-01-05', '1993-11-05']))
})
test('a date before birth or after the visit is never accepted', () => {
  for (const s of ['3.5.2036', '3.5.1931']) { const [e] = read(page(DTP, [row([s, s], 'dT')])); expect(e.dateLevel).not.toBe('sure'); for (const d of e.dose.dates) expect(d >= '1980-04-12' && d <= '2026-12-05').toBe(true) }
})
test('nothing legible: no invented date', () => {
  const [e] = read(page(DTP, [row('~', 'dT')]))
  expect([e.dateLevel, e.dose.precision]).toEqual(['unclear', 'range'])
})
test('a smudged date counts only as month or year', () => {
  const e = read(page(DTP, [row(['2.3.2001', '2.3.2001'], 'dT'), row(['9.6.2008', '9.8.2008', '4.6.2008'], 'dT', 0.3), row(['1.2.2019', '1.2.2019'], 'dT'), row(['5.2.2020', '5.2.2020'], 'dT')]))
  expect([e[1].dateLevel, e[1].dose.precision === 'day']).toEqual(['unclear', false])
})
test('month and year, or the year alone', () => {
  const e = read(page(DTP, [row(['3.1994', '3.1994'], 'dT'), row(['2004', '2004'], 'dT')]))
  expect(e.map(x => x.dose.precision)).toEqual(['month', 'year'])
})
test('according to the patient', () => {
  expect(read(page(OTHER, [row(['2019 ¦ lt. Patient', '2019 ¦ lt. Patient'], 'FSME')]))[0].dose.reported).toBe(true)
})
test('short names are easily confused, so the alternatives stay open', () => {
  const [e] = read(page(DTP, [row(['2.3.2001', '2.3.2001'], ['Te', 'Td', 'Te'])]))
  expect(e.nameLevel).toBe('check')
  expect(e.dose.others?.length).toBeGreaterThan(0)
})
test('an unknown name is said to be unknown', () => {
  const [e] = read(page(OTHER, [row(['2.3.2001', '2.3.2001'], 'Xqwrzk')]))
  expect([e.nameLevel, e.dose.antigens]).toEqual(['unclear', []])
})
test('nothing on a blurred photo counts as certain', () => {
  const r = parseBooklet([page(DTP, [row(['14.9.2016', '14.9.2016'], 'Boostrix')], { crisp: 0.3 })], '2026-12-05', '1980-04-12')
  expect([r.blurred, r.entries[0].dateLevel]).toEqual([[0], 'check'])
})
test('a slightly soft photo, which loses entries without a sign, is to be taken again too', () => {
  const at = (crisp: number) => parseBooklet([page(DTP, [row(['14.9.2016', '14.9.2016', '14.9.2016'], ['Boostrix', 'Boostrix'])], { crisp })], '2026-12-05', '1980-04-12')
  expect([at(0.53).blurred, at(0.53).entries[0].dateLevel]).toEqual([[0], 'check'])
  expect([at(0.62).blurred, at(0.62).entries[0].dateLevel]).toEqual([[], 'sure'])
  expect(at(0).blurred).toEqual([]) // no sharpness measured
})
test('table titles in both languages', () => {
  expect(['Diphtherie, Starrkrampf, Keuchhusten', 'Diphtérie, tétanos, coqueluche', 'Masern, Mumps, Röteln', 'Rougeole, oreillons, rubéole', 'FSME (Zeckenenzephalitis)', 'Encéphalite à tiques', 'Grippe / Covid-19', 'Autres vaccinations'].map(sectionOf)).toEqual(['dtp', 'dtp', 'mmr', 'mmr', 'tbe', 'tbe', 'flu', 'other'])
})

// ---- booklets that look different ----
/** a date that stands in no known table: what is left of it, what is right of it */
const free = (date: string, left: string, right: string, far = ''): RawRow => ({ ...row([date, date], right ? [right, right] : []), left: left ? [look(left), look(left)] : [], leftBox: { ...box, x: 50 }, leftRowBox: { ...box, x: 60 }, farLeft: [], farRight: far ? [look(far)] : [] })
const loose = (...rows: RawRow[]): RawPage => ({ ...page('', rows), tables: [{ title: '', loose: true, pitch: 10, x: 0, y: 0, rows }] })
const list = (p: RawPage, birth?: string) => read(p, birth).map(e => [e.dose.dates[0], e.dose.antigens.join()])

test('month names, stamps and the ISO order', () => {
  const day = (s: string) => read(page(OTHER, [row([s, s], 'FSME-Immun')]))[0].dose.dates[0]
  expect(['12. Mai 2015', '12 mai 2015', '3. März 2018', '4 févr. 2019', '8. Okt. 2021', '21 agosto 2012', '2021-06-08'].map(day)).toEqual(['2015-05-12', '2015-05-12', '2018-03-03', '2019-02-04', '2021-10-08', '2012-08-21', '2021-06-08'])
})
test('June and July differ by one letter, so a doubtful letter stays open', () => {
  const [e] = read(page(OTHER, [row(['5. Juni 2015', '5. Juli 2015'], 'FSME-Immun')]))
  expect(e.dateLevel).not.toBe('sure')
  expect(e.dose.dates).toEqual(expect.arrayContaining(['2015-06-05', '2015-07-05']))
})
test('the vaccine may stand left of the date', () => {
  const r = parseBooklet([loose(free('14.9.2016', 'Boostrix Polio', 'Dr. Muster'), free('3.10.2019', 'Influvac', 'Praxis Beispiel'))], '2026-12-05', '1980-04-12')
  expect(r.entries.map(e => [e.dose.dates[0], e.dose.antigens.join(), e.box.vaccine.x])).toEqual([['2016-09-14', 'D,IPV,T,P', 50], ['2019-10-03', 'FLU', 50]])
  expect(r.loose).toEqual([0])
})
test('or on the right, or behind another column', () => {
  expect(list(loose(free('14.9.2016', '', 'Boostrix'), free('3.10.2019', '', 'Influvac')))).toEqual([['2016-09-14', 'D,T,P'], ['2019-10-03', 'FLU']])
  expect(list(loose(free('14.9.2016', '', '0.5 ml', 'Boostrix'), free('3.10.2019', '', '0.5 ml', 'Influvac')))).toEqual([['2016-09-14', 'D,T,P'], ['2019-10-03', 'FLU']])
})
test('a date without a vaccine beside it is no vaccination', () => {
  expect(list(loose(free('12.4.1990', 'Ausgestellt am', ''), free('14.9.2016', '', 'Boostrix')))).toEqual([['2016-09-14', 'D,T,P']])
})
test('a grid is listed in order of time', () => {
  expect(list(loose(free('14.9.2016', '', 'Boostrix'), free('3.10.2001', '', 'FSME-Immun'), free('5.11.2001', '', 'FSME-Immun'))).map(x => x[0])).toEqual(['2001-10-03', '2001-11-05', '2016-09-14'])
})
test('a page that holds everything only shows what its entries show', () => {
  expect(parseBooklet([page('Impfungen', [row(['14.9.2016', '14.9.2016'], 'Boostrix')])], '2026-12-05', '1980-04-12').sections).toEqual(['dtp'])
  expect(parseBooklet([page(OTHER, [row(['14.9.2016', '14.9.2016'], 'Havrix')])], '2026-12-05', '1980-04-12').sections).toEqual(['other'])
})
test('diseases written out in full', () => {
  const of = (s: string) => read(page(OTHER, [row(['14.9.2016', '14.9.2016'], [s, s])]))[0].dose.antigens.join()
  expect(['Diphtherie, Tetanus, Pertussis', 'Diphtérie, tétanos, coqueluche', 'Diphtherie-Tetanus'].map(of)).toEqual(['D,T,P', 'D,T,P', 'D,T'])
})
