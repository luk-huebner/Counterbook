/** The person's page: names, birth date and town where the printed labels put them, and the place each was read. Invented readings only. */
import { expect, test } from 'vitest'
import { findPlace, parseBooklet, personFromLines, type RawPage, type RawRow } from '../src/reader/parse.ts'

const L = (s: string, x: number, y: number, c = 1) => ({ s, c, x, y, w: s.length * 7, h: 16 })
const place = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => ({ x, y, w, h })
const page = (lines: RawPage['lines'], person: RawPage['person'] = {}, tables: RawPage['tables'] = []): RawPage => ({ width: 2200, height: 1400, angle: 0, crisp: 0.8, ms: 1, passes: 1, tables, person, lines })
const box = (x: number, y: number) => ({ x, y, w: 120, h: 20 })
const said = (s: string, at: { x: number; y: number; w: number; h: number }, times = 3) => ({ readings: Array.from({ length: times }, () => ({ s, c: 1 })), box: at })
const text = (f: ReturnType<typeof personFromLines>['at']) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v!.s]))

test('one column of labels, the writing to their right and a little lower', () => {
  const lines = [L('Name', 60, 100), L('Muster', 200, 104), L('Vorname', 60, 150), L('Anna', 200, 154), L('Geburtsdatum', 60, 200), L('12.04.1980', 200, 204), L('Adresse', 60, 250), L('Testweg 3', 200, 254), L('8004 Zürich', 200, 300)]
  const { at, second } = personFromLines(lines)
  expect(text(at)).toEqual({ name: 'Muster', firstName: 'Anna', birth: '12.04.1980', address: 'Testweg 3', address2: '8004 Zürich' })
  expect(second).toEqual({})
  // read once, from a line: right, but somebody compares
  const p = parseBooklet([page(lines)], '2026-12-05').person!
  expect([p.name, p.firstName, p.birth, p.place, p.residence]).toEqual(['Muster', 'Anna', ['1980-04-12'], '8004 Zürich', 'ZH'])
  expect([p.nameLevel, p.birthLevel, p.placeLevel]).toEqual(['check', 'check', 'check'])
  expect(p.boxes.birth).toEqual({ page: 0, box: place(lines[5]) })
  expect(p.boxes.address2).toEqual({ page: 0, box: place(lines[8]) })
})

test('read several times where the labels put it, a person is certain', () => {
  const lines = [L('Name', 60, 100), L('Muster', 200, 104), L('Vorname', 60, 150), L('Anna', 200, 154), L('Geburtsdatum', 60, 200), L('12.04.1980', 200, 204)]
  const p = parseBooklet([page(lines, { name: said('Muster', box(200, 104)), firstName: said('Anna', box(200, 154)), birth: said('12.04.1980', box(200, 204)) })], '2026-12-05').person!
  expect([p.name, p.firstName, p.birth, p.nameLevel, p.birthLevel]).toEqual(['Muster', 'Anna', ['1980-04-12'], 'sure', 'sure'])
})

test('BAG card: "Vorname" beside "Name", boxes on M/W; the surname is not written twice and the birth crop shows the date', () => {
  const lines = [L('Name:', 40, 100), L('Beispiel', 110, 96), L('Vorname:', 420, 100), L('Lena', 510, 96), L('Geburtsdatum:', 40, 160), L('03.05.1990', 170, 156), L('M', 420, 160), L('W', 480, 160), L('Adresse:', 40, 220), L('Probeweg 1', 130, 216), L('3007 Bern', 130, 262)]
  // what the recogniser does with two columns of labels: one place for both names, the birth date on the sex boxes
  const swift = { name: said('Beispiel', box(110, 96)), firstName: said('Beispiel', box(110, 96)), birth: said('W', box(480, 160)) }
  const p = parseBooklet([page(lines, swift)], '2026-12-05').person!
  expect([p.name, p.firstName, p.birth]).toEqual(['Beispiel', 'Lena', ['1990-05-03']])
  expect(p.boxes.birth?.box).toEqual(place(lines[5]))
  expect(p.boxes.firstName?.box).toEqual(place(lines[3]))
  expect([p.place, p.residence, p.nameLevel, p.birthLevel]).toEqual(['3007 Bern', 'BE', 'check', 'check'])
})

test('BAG form header: name, first name and birth date on one row', () => {
  const lines = [L('Name:', 264, 115), L('Brügger', 311, 112), L('Vorname:', 478, 110), L('Lukas', 543, 107), L('Geburtsdatum', 701, 107), L('01.02.96', 790, 107)]
  expect(text(personFromLines(lines).at)).toEqual({ name: 'Brügger', firstName: 'Lukas', birth: '01.02.96' })
})

test('the value after the colon, in French and Italian; the label in a second language is no value', () => {
  expect(text(personFromLines([L('Nom: Dufour', 50, 100), L('Prénom: Bertrand', 50, 140), L('Date de naissance :22.07.1958', 50, 180)]).at)).toEqual({ name: 'Dufour', firstName: 'Bertrand', birth: '22.07.1958' })
  expect(text(personFromLines([L('Cognome:Pittet', 50, 100), L('Nome: Noé', 50, 140)]).at)).toEqual({ name: 'Pittet', firstName: 'Noé' })
  expect(text(personFromLines([L('date of birth / né(e) le', 50, 100), L('21 MAY 1979', 300, 100)]).at)).toEqual({ birth: '21 MAY 1979' })
})

test('labels about the vaccine, the doctor or the parents are not the person', () => {
  const lines = [L('Name des Impfstoffs', 50, 100), L('Boostrix', 250, 100), L('Nom commercial', 50, 140), L('Infanrix', 250, 140), L('Name der Mutter', 50, 180), L('Erika', 250, 180), L('Stempel / Unterschrift', 50, 220)]
  expect(personFromLines(lines).at).toEqual({})
})

test('photos read equally well: the one with plain names wins over "(ukas"', () => {
  const header = (first: string) => page([L('Name:', 264, 115), L('Brügger', 311, 112), L('Vorname:', 478, 110), L(first, 543, 107), L('Geburtsdatum', 701, 107), L('01.02.96', 790, 107)])
  expect(parseBooklet([header('(ukas'), header('LUKAS')], '2026-12-05').person?.firstName).toBe('LUKAS')
  expect(parseBooklet([header('LUKAS'), header('(ukas')], '2026-12-05').person?.firstName).toBe('LUKAS')
})

test("two booklets in one photo: the second person is told apart, and their birth date does not make their entries this person's", () => {
  const left = [L('Name', 100, 100), L('Imhof', 250, 104), L('Vorname', 100, 160), L('Mia', 250, 164), L('Geburtsdatum', 100, 220), L('02.02.2019', 250, 224)]
  const right = [L('Name', 1200, 100), L('Imhof', 1350, 104), L('Vorname', 1200, 160), L('Sandra', 1350, 164), L('Geburtsdatum', 1200, 220), L('17.07.1987', 1350, 224), L('Adresse', 1200, 280), L('Fiktivweg 7', 1350, 284)]
  const { at, second } = personFromLines([...left, ...right])
  expect(text(at)).toEqual({ name: 'Imhof', firstName: 'Mia', birth: '02.02.2019' })
  expect(text(second)).toEqual({ name: 'Imhof', firstName: 'Sandra', birth: '17.07.1987', address: 'Fiktivweg 7' })

  const r = (d: string, v: string, x: number): RawRow => ({ date: [d, d].map(s => ({ s, c: 1 })), vaccine: [v, v].map(s => ({ s, c: 1 })), notes: [], sharp: 0.8, dateBox: box(x, 0), vaccineBox: box(x + 150, 0), rowBox: box(x, 0) })
  const DTP = 'Diphtherie, Tetanus, Pertussis, Polio'
  const doses = page([], {}, [{ title: DTP, pitch: 30, x: 100, y: 300, rows: [r('05.04.2019', 'Infanrix hexa', 100)] }, { title: DTP, pitch: 30, x: 1200, y: 300, rows: [r('14.9.87', 'DiTePer Polio', 1200), r('3.6.2005', 'Td-pur', 1200)] }])
  const read = parseBooklet([page([...left, ...right]), doses], '2026-12-05')
  const p = read.person!
  expect([p.firstName, p.birth, p.birthLevel, p.nameLevel, p.other]).toEqual(['Mia', ['2019-02-02'], 'check', 'check', { birth: '1987-07-17' }])
  const sure = read.entries.filter(e => e.dateLevel === 'sure' && e.nameLevel === 'sure').map(e => e.dose.dates[0])
  expect(sure).toEqual(['2019-04-05'])
})

test('a town whose postcode is not in the list, such as "3000 Bern", gives its canton, to be checked', () => {
  expect(findPlace('3000 Bern')).toMatchObject({ label: '3000 Bern', canton: 'BE' })
  expect(findPlace('3000 Bern')!.score).toBeLessThan(0.65)
  expect(findPlace('6000 Lucerne')).toMatchObject({ canton: 'LU' })
  expect(findPlace('3000 Thun')).toBeUndefined()
  expect(findPlace('3007 Bern')).toMatchObject({ label: '3007 Bern', canton: 'BE', score: 1 })
})
