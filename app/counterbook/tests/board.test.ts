/** The customer's dashboard: every number comes from the doses on the phone and the rules, nothing else. */
import { describe, expect, test } from 'vitest'
import { CANTONS, FACTS, type Facts, type GroupId } from '../src/engine/index.ts'
import { ahead, analyseOn, behind, board, groupOf, lanesFor, perYear, tally } from '../src/ui/board.ts'
import { fromPharmacy, phoneDose, type Diary, type DiaryDose } from '../src/ui/diary.ts'
import { packIntake, unpackIntake } from '../src/ui/intake.ts'
import { zip } from '../src/ui/hand.ts'
import { initial, reduce, view } from '../src/ui/state.ts'

const TODAY = '2026-12-05'
// as the check leaves them: every question answered "no", the counter's own questions not asked
const OWN = ['ticks', 'chickenpox', 'tetanusSaid']
const facts = (x: Facts = {}): Facts => ({ ...Object.fromEntries(FACTS.filter(f => f.group !== 'safety' && !OWN.includes(f.id)).map(f => [f.id, 'no'])), ticks: 'no', chickenpox: 'yes', ...x })
const diary = (age: number, doses: DiaryDose[], x: Partial<Diary> = {}): Diary => ({ v: 1, age, canton: 'BS', facts: facts(), doses, visits: [], since: '2026-11-01', ...x })
const lanes = (d: Diary) => board(d, analyseOn(d, TODAY), TODAY)
const lane = (d: Diary, g: GroupId) => lanes(d).lanes.find(l => l.group === g)

describe('a dose entered on the phone', () => {
  test('tetanus booster at 40: the next one 20 years later, with the basic series assumed complete', () => {
    expect(lane(diary(40, [{ group: 'dtp', date: TODAY, by: 'me', booster: true }]), 'dtp')).toMatchObject({ shade: 'ok', next: '2046-12-05', share: 0 })
  })
  test('tetanus "first doses or not sure": the series goes on', () => {
    expect(lane(diary(40, [{ group: 'dtp', date: TODAY, by: 'me' }]), 'dtp')).toMatchObject({ shade: 'later', next: '2027-02-05' })
  })
  test('TBE booster: ten years', () => {
    expect(lane(diary(40, [{ group: 'tbe', date: TODAY, by: 'me', booster: true }], { facts: facts({ ticks: 'yes' }) }), 'tbe')).toMatchObject({ shade: 'ok', next: '2036-12-05' })
  })
  test('a dose the person entered counts on their own page, it is not "to be checked"', () => {
    expect(lane(diary(70, [{ group: 'flu', date: TODAY, by: 'me' }]), 'flu')).toMatchObject({ shade: 'ok', next: '2027-10-15' })
  })
})

describe('the ring and the next date', () => {
  test('only what is recommended counts, and only what is up to date fills it', () => {
    const b = lanes(diary(70, [{ group: 'flu', date: TODAY, by: 'pharmacy' }, { group: 'dtp', date: '2019-05-02', by: 'pharmacy', booster: true }]))
    expect(b.lanes.map(l => `${l.group}:${l.shade}`)).toEqual(['flu:ok', 'covid:due', 'zoster:due', 'pneumo:due', 'dtp:ok'])
    expect(b.done).toBe(2)
  })
  test('without a booklet and without a tetanus entry the phone cannot tell, and says so', () => {
    expect(lane(diary(40, []), 'dtp')?.shade).toBe('info')
  })
  test('a visit the pharmacy planned comes before the dates of the rules', () => {
    const d = diary(40, [{ group: 'tbe', date: TODAY, by: 'pharmacy' }], { facts: facts({ ticks: 'yes' }), visits: [{ date: '2027-01-08', groups: ['tbe'] }] })
    expect(lanes(d).next).toMatchObject({ date: '2027-01-08', groups: ['tbe'], planned: true, since: TODAY })
  })
  test('the ring around the next date fills from the last dose', () => {
    const b = lanes(diary(40, [{ group: 'dtp', date: '2016-12-05', by: 'me', booster: true }]))
    expect(b.next).toMatchObject({ date: '2036-12-05', since: '2016-12-05', planned: false })
  })
})

describe('doses handed over by the pharmacy', () => {
  test('tetanus or TBE without a later date in the plan was the last dose needed, so it is a booster', () => {
    expect(fromPharmacy(['dtp', 'tbe', 'flu'], TODAY, [{ date: '2027-01-08', groups: ['tbe'] }])).toEqual([
      { group: 'dtp', date: TODAY, by: 'pharmacy', booster: true },
      { group: 'tbe', date: TODAY, by: 'pharmacy' },
      { group: 'flu', date: TODAY, by: 'pharmacy' },
    ])
  })
})

describe('the charts', () => {
  const seventy = () => lanes(diary(70, [{ group: 'flu', date: TODAY, by: 'pharmacy' }, { group: 'dtp', date: '2019-05-02', by: 'pharmacy', booster: true }]))
  test('to do: what is due now first, then by date; done: the latest first; the bar counts each state once', () => {
    const b = seventy()
    expect(ahead(b.lanes).map(l => l.group)).toEqual(['covid', 'zoster', 'pneumo', 'flu', 'dtp'])
    expect(behind(b.lanes).map(l => l.group)).toEqual(['flu', 'dtp'])
    expect(tally(b.lanes)).toEqual([{ shade: 'ok', n: 2 }, { shade: 'due', n: 3 }])
  })
  test('per year: doses given, what is due now in this year, the next date in its own year, the rest outside', () => {
    const { years, before, after } = perYear(seventy().lanes, TODAY)
    expect(years.map(y => y.year)).toEqual([2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029])
    expect(years.find(y => y.year === 2026)).toEqual({ year: 2026, given: 1, due: 3, later: 0 })
    expect(years.find(y => y.year === 2027)).toEqual({ year: 2027, given: 0, due: 0, later: 1 })
    expect([before, after]).toEqual([1, 1])
  })
  test('a vaccine written in a booklet belongs to its group; combined ones count for tetanus', () => {
    expect([groupOf(['D', 'T', 'P', 'IPV', 'Hib', 'HBV']), groupOf(['FLUhd']), groupOf(['PPV23']), groupOf(['M', 'Mu', 'R'])]).toEqual(['dtp', 'flu', 'pneumo', undefined])
  })
  test('a dose only the customer reported is drawn hollow', () => {
    const d = diary(70, [])
    expect(lanesFor(analyseOn(d, TODAY), [{ group: 'flu', date: '2026-11-01', heard: true }], [], TODAY).find(l => l.group === 'flu')).toMatchObject({ past: ['2026-11-01'], heard: ['2026-11-01'] })
  })
})

describe('the customer code carries the doses on the phone', () => {
  const doses: DiaryDose[] = [{ group: 'dtp', date: '2019-05-02', by: 'me', booster: true }, { group: 'flu', date: TODAY, by: 'pharmacy' }]
  test('they come back as they were, with everything else', async () => {
    const x = await unpackIntake(await packIntake({ lang: 'fr', age: 70, sex: 'f', canton: 'BS', facts: facts(), want: ['covid'], doses }))
    expect(x).toMatchObject({ lang: 'fr', age: 70, sex: 'f', canton: 'BS', want: ['covid'], doses })
  })
  test('a code without doses reads as before', async () => {
    const x = await unpackIntake(await packIntake({ lang: 'de', age: 40, canton: 'ZH', facts: {}, want: [] }))
    expect(x).toMatchObject({ age: 40, canton: 'ZH' })
    expect(x && 'doses' in x).toBe(false)
  })
  test('a damaged dose is left out; the rest of the code still counts', async () => {
    const code = await zip([1, 0, 40, 0, CANTONS.indexOf('ZH'), [], [], [[0, '2026-02-30', 0, 0], [99, '2026-01-01', 0, 0], 'x', [0, '2025-10-20', 1, 0]]])
    expect((await unpackIntake(code))?.doses).toEqual([{ group: 'flu', date: '2025-10-20', by: 'pharmacy' }])
  })
})

describe('at the counter, after the code', () => {
  const start = () => reduce(initial(), { do: 'intake', value: { birth: '1956-06-05', residence: 'BS', facts: facts(), focus: [], doses: [phoneDose({ group: 'flu', date: '2026-11-01', by: 'pharmacy' }, 0)] } })
  const flu = (s: ReturnType<typeof start>) => view(s).result!.groups.find(g => g.group === 'flu')!.due
  test('a dose from the phone is listed but does not count until the pharmacist confirms it', () => {
    const s = start()
    expect(s.record).toBe('none')
    expect(view(s).rows[0].dose).toMatchObject({ reported: true, from: 'phone' })
    expect([flu(s).status, flu(s).headline.k]).toEqual(['info', 'head.entry'])
  })
  test('"counts" makes it count, "do not count" leaves it out', () => {
    expect(flu(reduce(start(), { do: 'edit', id: 'phone0', value: { reported: false } })).status).toBe('ok')
    expect(flu(reduce(start(), { do: 'edit', id: 'phone0', value: { excluded: true } })).headline.k).toBe('head.season')
  })
})
