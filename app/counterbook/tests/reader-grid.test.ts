/** The official BAG form with tick columns (benchmark of 5 Dec 2026: B8, B10, R1, R2). Invented lines of text, as the recogniser delivers them. */
import { expect, test } from 'vitest'
import { gridDate, gridTable } from '../src/reader/grid.ts'
import { parseBooklet, type RawPage } from '../src/reader/parse.ts'

type Line = RawPage['lines'][number]
const L = (s: string, x: number, y: number, c = 1, w = s.length * 7, h = 16): Line => ({ s, c, x, y, w, h })
const page = (lines: Line[], tables: RawPage['tables'] = []): RawPage => ({ width: 1000, height: 1500, angle: 0, crisp: 0.8, ms: 1, passes: 1, tables, person: {}, lines })
const HEAD = [L('Pro Impfstoff eine Zeile, alle Komponenten mit X markieren', 260, 170), L('Basisimpfungen', 260, 200), L('Diphtherie - Diphtheria', 480, 290),
  L('Impfstoff', 255, 295), L('Handelsname', 255, 315), L('Hersteller', 255, 328), L('Lot-Nr.', 255, 341), L('Datum', 380, 338), L('Stempel/Unterschrift', 740, 338)]
const FOOT = [L('Wichtige Angaben:', 210, 1180), L('Datum der Varizellendiagnose:', 190, 1376)]

test('tick marks and a split day are taken off a date', () => {
  expect(gridDate('14.6.01 X x xx')).toBe('14.6.01')
  expect(gridDate('22.08.2000 x × x')).toBe('22.08.2000')
  expect(gridDate('02. JUNI 19962X XX')).toBe('02. JUNI 1996')
  expect(gridDate('0 3. FEB. 1997')).toBe('03. FEB. 1997')
})

test('a page that is not a BAG form is left to the table finder', () => {
  expect(gridTable(page([L('Diphtherie · Tetanus · Pertussis', 100, 100), L('12.3.2001', 100, 200)]))).toBeUndefined()
})

test('rows of a BAG form are rebuilt from the lines: date column, name on the left, stamps ignored', () => {
  const t = gridTable(page([...HEAD,
    L('Infanrix hexa', 264, 363), L('DTPa-IPV-HepB+HIb', 241, 378), L('4.4.96', 385, 378), L('xXxxx x', 476, 376, 0.3), L('Dr. med. A. Kessler', 764, 360), L('3008 Bern', 790, 391),
    L('Prevenar13', 248, 434), L('4.4.96', 385, 433),
    // vaccine name and date read as one line
    L('Prevenar13° 02. JUNI 1996', 241, 542, 0.5, 228),
    // a label inside the table with its own "Lot-Nr." and expiry: neither is a heading nor a dose
    L('Shingrix®', 124, 600), L('EXP. 07.2022', 122, 615, 0.3), L('10.03.2025', 380, 603),
    // two doses written in one cell
    L('Spikevax', 260, 700), L('Lot-Nr.', 260, 716), L('12.06.21', 380, 700), L('10.07.21', 380, 722),
    // a stamp with a date-like post code
    L('Bahnhofplatz 3, 8001 Zürich', 760, 760), L('Havrix 1440', 255, 790), L('18.03.2018', 380, 790), ...FOOT]))!
  expect(t.grid).toBe(true)
  expect(t.rows.map(r => [r.date[0].s, r.vaccine[0]?.s ?? ''])).toEqual([
    ['4.4.96', 'Infanrix hexa ¦ DTPa-IPV-HepB+HIb'], ['4.4.96', 'Prevenar13'], ['02. JUNI 1996', 'Prevenar13°'], ['10.03.2025', 'Shingrix® ¦ EXP. 07.2022'],
    ['12.06.21', 'Spikevax'], ['10.07.21', 'Spikevax'], ['18.03.2018', 'Havrix 1440']])
})

test('a badly read date still counts when it stands in the date column, and gets its own vaccine', () => {
  const t = gridTable(page([...HEAD, L('Efluelda', 113, 614, 0.5), L('20.10.25', 380, 631), L('Comimaty KP.2', 109, 666, 0.5), L('O5.11.24', 380, 680, 0.3), ...FOOT]))!
  expect(t.rows.map(r => [r.date[0].s, r.vaccine[0]?.s])).toEqual([['20.10.25', 'Efluelda'], ['O5.11.24', 'Comimaty KP.2']])
})

test('on a BAG form the broken tables of the reader program are replaced, nothing below the table becomes an entry', () => {
  const broken: RawPage['tables'] = [{ title: 'Brügger', pitch: 150, x: 0, y: 170, rows: [{ date: [], vaccine: [{ s: 'Name: · Geburtsdatum: · Adresse: · 1205 Genève', c: 1 }], notes: [], sharp: 1, dateBox: { x: 0, y: 0, w: 1, h: 1 }, vaccineBox: { x: 0, y: 0, w: 1, h: 1 }, rowBox: { x: 0, y: 0, w: 1, h: 1 } }] }]
  const r = parseBooklet([page([...HEAD, L('Td-pur', 255, 400), L('14.03.91', 380, 400), L('Boostrix', 255, 460, 0.5), L('22.08.2000 x x x', 380, 460, 0.5), ...FOOT, L('Geburtsdatum: 30.03.75', 80, 1015)], broken)], '2026-12-05')
  expect(r.entries.map(e => [e.dose.dates[0], e.dose.antigens.join(), e.dateLevel])).toEqual([['1991-03-14', 'D,T', 'sure'], ['2000-08-22', 'D,T,P', 'check']])
})

test('one reading only: a date the recogniser was unsure of is never certain', () => {
  const r = parseBooklet([page([...HEAD, L('Td', 255, 500), L('4.499', 380, 500, 0.3), ...FOOT])], '2026-12-05', '1959-08-08')
  expect(r.entries).toHaveLength(1)
  expect(r.entries[0].dateLevel).not.toBe('sure')
})

test('the birth date printed on the form is found, but always to be checked', () => {
  const r = parseBooklet([page([...HEAD, L('Geburtsdatum:', 78, 1015), L('08.08.1959', 246, 1020, 0.3), ...FOOT])], '2026-12-05')
  expect(r.person?.birth[0]).toBe('1959-08-08')
  expect(r.person?.birthLevel).toBe('check')
})
