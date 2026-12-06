/** The booklet in the customer's profile: photos read on the phone, the entries carried in the code, compared at the counter. */
import { describe, expect, test } from 'vitest'
import type { RawPage, RawRow } from '../src/reader/parse.ts'
import { entriesFrom } from '../src/ui/book.ts'
import { bookDose, bookLanes, type BookEntry } from '../src/ui/diary.ts'
import { packIntake, unpackIntake } from '../src/ui/intake.ts'
import { entriesOf } from '../src/ui/history.ts'
import { zip } from '../src/ui/hand.ts'
import { initial, reduce, view } from '../src/ui/state.ts'

const box = { x: 0, y: 0, w: 10, h: 10 }, look = (s: string) => ({ s, c: 0.5 })
const row = (dates: string[], names: string[]): RawRow => ({ date: dates.map(look), vaccine: names.map(look), notes: [], sharp: 0.8, dateBox: box, vaccineBox: box, rowBox: box })
const page: RawPage = {
  width: 100, height: 100, angle: 0, crisp: 0.8, ms: 1, passes: 1, lines: [],
  tables: [{ title: 'Diphtherie, Tetanus, Pertussis, Polio', pitch: 10, x: 0, y: 0, rows: [row(['14.9.2016', '14.9.2016', '14.9.2016'], ['Boostrix', 'Boostrix']), row(['~'], ['dT'])] }],
  person: { name: { readings: [look('Muster')], box }, birth: { readings: [look('12.04.1980')], box } },
}

describe('reading a booklet photo in the profile', () => {
  const found = entriesFrom(page, 3)
  test('the vaccination only: never the name or the date of birth', () => {
    expect(JSON.stringify(found)).not.toMatch(/Muster|1980-04-12/)
  })
  test('a clear entry is kept as read; a date that cannot be read is left out and the entry marked', () => {
    expect(found[0]).toEqual({ label: 'Boostrix', antigens: ['D', 'T', 'P'], date: '2016-09-14', precision: 'day', photo: 3 })
    expect(found[1]).toMatchObject({ label: 'dT', unsure: true, photo: 3 })
    expect(found[1].date).toBeUndefined()
  })
})

describe('the booklet entries travel in the customer\'s code', () => {
  const book: BookEntry[] = [
    { label: 'Boostrix', antigens: ['D', 'T', 'P'], date: '2016-09-14', precision: 'day', photo: 1 },
    { label: 'FSME-Immun', antigens: ['TBE'], date: '2019-03-15', precision: 'month', unsure: true, photo: 2 },
    { label: 'dT', antigens: ['D', 'T'], precision: 'year', unsure: true, photo: 2 },
  ]
  const base = { lang: 'de' as const, age: 70, canton: 'ZH' as const, facts: {}, want: [] }
  test('kept as they were, also without doses typed in on the phone', async () => {
    expect((await unpackIntake(await packIntake({ ...base, book })))?.book).toEqual(book)
  })
  test('what does not belong is dropped; a code without entries reads as before', async () => {
    const bad = await zip([1, 0, 70, 0, 0, [], [], [], [['X', 'T.nonsense', '2016-02-30', 0, 0, 1], ['Y', 'T', '2016-02-03', 7, 0, 1], [5, 'T', '', 0, 0, 1]]])
    expect((await unpackIntake(bad))?.book).toEqual([{ label: 'X', antigens: ['T'], precision: 'day', photo: 1 }])
    const old = await unpackIntake(await packIntake(base))
    expect(old?.book).toBeUndefined()
    expect(old?.age).toBe(70)
  })
  test('at the counter they wait to be compared, with their photo number; a month stays a month', () => {
    const d = bookDose(book[1], 0)
    expect(d).toMatchObject({ id: 'book0', reported: true, from: 'phone', photo: 2, unsure: true, precision: 'month', antigens: ['TBE'] })
    expect(d.dates).toEqual(['2019-03-15', '2019-03-01', '2019-03-31'])
    expect(bookDose(book[2], 1).dates).toEqual([])
  })
  test('with entries from booklet photos the person has a booklet; counting them settles the doubt', () => {
    const doses = book.map(bookDose)
    let s = reduce(initial(), { do: 'intake', value: { birth: '1956-06-05', residence: 'ZH', facts: {}, focus: [], doses } })
    expect(s.record).toBe('booklet')
    const v = view(s), doubts = () => new Set([...view(s).result!.groups, ...view(s).result!.extras].flatMap(g => g.doubts.map(x => x.doseId)))
    expect(entriesOf(v.rows, s.photos).find(e => e.id === 'book1')).toMatchObject({ from: { phone: true, photo: 2 }, unsure: true })
    for (const id of doubts()) s = reduce(s, { do: 'edit', id, value: { reported: false } })
    expect(doubts().size).toBe(0)
    expect(reduce(initial(), { do: 'intake', value: { birth: '1956-06-05', residence: 'ZH', facts: {}, focus: [] } }).record).toBe('none')
  })
  test('the profile\'s chart: one dot per group, tetanus for the tetanus line, nothing without a date', () => {
    expect(bookLanes(book)).toEqual([{ group: 'dtp', date: '2016-09-14' }, { group: 'tbe', date: '2019-03-15' }])
    expect(bookLanes([{ label: 'Polio', antigens: ['IPV'], date: '2001-01-01', precision: 'day', photo: 1 }])).toEqual([])
  })
})
