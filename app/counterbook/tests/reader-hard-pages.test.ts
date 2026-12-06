/** Messy pages: stickers over each other, Cyrillic look-alikes, a recogniser that guesses. Invented readings only. */
import { expect, test } from 'vitest'
import { parseBooklet, type Box, type RawPage, type RawRow } from '../src/reader/parse.ts'

const at = (x: number, y: number, w = 450, h = 96): Box => ({ x, y, w, h })
const looks = (s: string | string[], c = 1) => [s].flat().map(s => ({ s, c }))
const row = (date: string | string[], vaccine: string | string[], box: Box, c = 1): RawRow => ({ date: looks(date, c), vaccine: looks(vaccine), notes: [], sharp: 0.8, dateBox: { ...box, w: 120 }, vaccineBox: { ...box, x: box.x + 130, w: box.w - 130 }, rowBox: box })
const page = (tables: RawPage['tables'], lines: RawPage['lines'] = []): RawPage => ({ width: 2000, height: 1600, angle: 0, crisp: 0.8, ms: 1, passes: 1, tables, person: {}, lines })
const table = (title: string, rows: RawRow[]) => ({ title, pitch: 100, x: rows[0]?.rowBox.x ?? 0, y: rows[0]?.rowBox.y ?? 0, rows })
const read = (p: RawPage) => parseBooklet([p], '2026-12-05', '1950-04-12').entries
const FLU = 'Grippe • Influenza', thrice = (s: string) => [s, s, s]

test('stickers over each other: a table found again with a date for a title gives no second copy of its rows', () => {
  const flu = table(FLU, [row(thrice('24.10.2023'), thrice('Efluelda'), at(300, 840)), row(thrice('30.10.2024'), thrice('Efluelda'), at(300, 946)), row(thrice('21.10.25'), thrice('Efluelda'), at(294, 1045))])
  const again = [table('19.10.2022', [row(thrice('24.10.2023'), thrice('Efluelda'), at(304, 862)), row(thrice('30.10.2024'), thrice('Efluelda'), at(299, 939)), row(thrice('21.10.25'), thrice('Efluelda'), at(293, 1038))]),
    table('24.10.2023', [row(thrice('30.10.2024'), thrice('Efluelda'), at(299, 903, 466, 167)), row(thrice('21.10.25'), thrice('Efluelda'), at(294, 1002, 466, 167))])]
  const covid = table('Covid-19', [row(thrice('12.04.2021'), thrice('Comirnaty'), at(1135, 465))])
  for (const tables of [[flu, ...again, covid], [...again, flu, covid]]) {
    const got = read(page(tables)).map(e => `${e.dose.dates[0]} ${e.dose.antigens.join('+')}`)
    expect(got.sort()).toEqual(['2021-04-12 COV', '2023-10-24 FLU+FLUhd', '2024-10-30 FLU+FLUhd', '2025-10-21 FLU+FLUhd'])
  }
})

test('two tables side by side keep all their rows', () => {
  const got = read(page([table(FLU, [row(thrice('24.10.2023'), thrice('Vaxigrip'), at(300, 840))]), table(FLU, [row(thrice('24.10.2023'), thrice('Vaxigrip'), at(800, 840))])]))
  expect(got.length).toBe(2)
})

test('"Influenza-Hochdosis-Impfstoff" is the high-dose flu vaccine, "Infanrix-IPV+Hib" has no hepatitis B', () => {
  const [hd] = read(page([table(FLU, [row(thrice('30.10.2024'), thrice('Influenza-Hochdosis-Impfstoff ¦ Lot: X1F27B'), at(300, 946))])]))
  expect([...hd.dose.antigens].sort()).toEqual(['FLU', 'FLUhd'])
  const [ipv] = read(page([table('Diphtherie • Tetanus • Pertussis • Polio', [row(thrice('25.3.98'), thrice('Infanrix-IPV+Hib ¦ Ch.-B. A20CA113A'), at(300, 400))])]))
  expect([...ipv.dose.antigens].sort()).toEqual(['D', 'Hib', 'IPV', 'P', 'T'])
  expect(ipv.nameLevel).toBe('sure')
})

test('a name made of Cyrillic look-alikes is recognised, but checked; a Cyrillic letter in the batch number changes nothing', () => {
  const [e] = read(page([table(FLU, [row(thrice('22.10.19'), ['Нахіgrр', 'Нахідпр', 'Vахідір'], at(333, 448))])]))
  expect([e.dose.antigens, e.nameLevel]).toEqual([['FLU'], 'check'])
  const [f] = read(page([table('Diphtherie • Tetanus • Pertussis • Polio', [row(thrice('25.3.98'), thrice('Infanrix-IPV+Hib ¦ Ch.-B. A2OCAIIЗA'), at(300, 400))])]))
  expect(f.nameLevel).toBe('sure')
})

test('a date the recogniser read mostly at its lowest confidence is to be checked, even when the looks agree', () => {
  const [e] = read(page([table(FLU, [row(['29.10.19', '29.10.19', '29.10.19', '29.10.19', '29.10.19'], thrice('Vaxigrip'), at(333, 448), 0.3)])]))
  expect([e.dose.dates[0], e.dateLevel]).toEqual(['2019-10-29', 'check'])
  const [f] = read(page([table(FLU, [row(['29.10.19', '29.10.19', '29.10.19', '29.10.19', '29.10.19'], thrice('Vaxigrip'), at(333, 448), 0.5)])]))
  expect(f.dateLevel).toBe('sure')
})

test('a vaccine cell cut too small: the name on the page inside the row counts, to be checked; a plan written there does not', () => {
  const line = (s: string, x: number, y: number) => ({ s, c: 1, x, y, w: s.length * 11, h: 31 })
  const r = row(thrice('21.10.25'), thrice('Lot V5B27'), at(272, 452, 475, 104))
  const [e] = read(page([table('Grippe • Covid-19', [r])], [line('21.10.25', 289, 472), line('Vaxigrip Tetra', 468, 471), line('Lot V5B27', 470, 504)]))
  expect([e.dose.antigens, e.nameLevel]).toEqual([['FLU'], 'check'])
  const [f] = read(page([table('Grippe • Covid-19', [row(thrice('21.10.25'), thrice('Lot V5B27'), at(272, 452, 475, 104))])], [line('Prochain rappel : dT 2036', 468, 471)]))
  expect(f.dose.antigens).not.toEqual(['D', 'T'])
})
