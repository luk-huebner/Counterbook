/** At the counter after the pharmacists' interviews: the profile's answers to confirm, the check before the sheet, the history from every booklet. */
import { describe, expect, test } from 'vitest'
import { FACT, FACTS, type Dose, type Facts } from '../src/engine/index.ts'
import { PASSAGES } from '../src/data/passages.ts'
import { checkedOn, gateOf, questionRows, ready, safetyLeft, signatureOf } from '../src/ui/approve.ts'
import { INFO } from '../src/ui/About.tsx'
import { entriesOf, linesOf } from '../src/ui/history.ts'
import { makeHand, pack, unpack, zip } from '../src/ui/hand.ts'
import { applyEdit, fromCustomer, initial, needsReview, reduce, view, type Photo, type Row } from '../src/ui/state.ts'

const OWN = ['ticks', 'chickenpox', 'tetanusSaid']
const allNo = (x: Facts = {}): Facts => ({ ...Object.fromEntries(FACTS.filter(f => f.group !== 'safety' && !OWN.includes(f.id)).map(f => [f.id, 'no'])), ...x })
const intake = (facts: Facts) => reduce(initial(), { do: 'intake', value: { birth: '1980-06-05', sex: 'f', residence: 'ZH', facts, focus: [] } })

describe('answers from the customer\'s profile', () => {
  test('kept as said, marked to confirm; denials, safety and the counter\'s own questions stay with the pharmacist', () => {
    const x = fromCustomer({ drugs: 'cortisone', heart: 'no', acute: 'yes', ticks: 'yes', diabetes: 'unknown', nonsense: 'yes' })
    expect(x.facts).toEqual({ drugs: 'cortisone', diabetes: 'unknown' })
    expect(x.heard.sort()).toEqual(['diabetes', 'drugs'])
    expect(x.unsure).toEqual(['diabetes'])
  })
  test('"correct, nothing else" confirms the named illness and answers the rest of its group with no', () => {
    const s = intake({ drugs: 'cortisone' })
    const row = questionRows(s, view(s)).rows.find(r => r.group === 'immune')!
    expect(row.heard).toEqual(['drugs'])
    expect(row.rest.length).toBeGreaterThan(0)
    const after = reduce(s, { do: 'confirm', ids: row.heard, rest: row.rest })
    expect(after.heard).toEqual([])
    expect(after.facts.drugs).toBe('cortisone')
    for (const id of row.rest) expect(after.facts[id]).toBe('no')
    expect(questionRows(after, view(after)).rows.find(r => r.group === 'immune')!.rest).toEqual([])
  })
  test('answering a question at the counter takes it off the list to confirm', () => {
    const s = reduce(intake({ drugs: 'cortisone' }), { do: 'facts', value: { drugs: 'high' } })
    expect(s.heard).toEqual([])
  })
})

describe('the check before the sheet goes to the person', () => {
  // the profile named cortisone; the pharmacist confirms it, says no to the other groups and asks before the injection
  const settled = () => {
    let s = intake({ drugs: 'cortisone' })
    const immune = questionRows(s, view(s)).rows.find(r => r.group === 'immune')!
    s = reduce(s, { do: 'confirm', ids: immune.heard, rest: immune.rest })
    const rest = Object.fromEntries(Object.entries(allNo()).filter(([id]) => s.facts[id] === undefined))
    s = reduce(s, { do: 'facts', value: { ...rest, ticks: 'no', tetanusSaid: 'no', acute: 'no', allergy: 'no', bleeding: 'no', zosterNow: 'no', pregnancy: 'no' } })
    return s
  }
  test('not ready while anything from the profile is unconfirmed or the person is not confirmed', () => {
    const s = intake({ drugs: 'cortisone' }), g = gateOf(s, view(s))
    expect(g.health).toBe(false)
    expect(g.person).toBe(false)
    expect(ready(g)).toBe(false)
  })
  test('ready once everything is settled; the questions before the injection include immune system and pregnancy', () => {
    const s = reduce(settled(), { do: 'set', value: { personOk: true } }), v = view(s)
    expect(safetyLeft(s, v)).toEqual([])
    expect(gateOf(s, v)).toEqual({ person: true, entries: true, health: true, safety: true, scans: true })
    expect(safetyLeft({ ...s, facts: { ...s.facts, pregnancy: undefined as unknown as string } }, v)).toEqual(['pregnancy'])
  })
  test('a change after the check takes the check back', () => {
    let s = reduce(settled(), { do: 'set', value: { personOk: true } })
    s = reduce(s, { do: 'set', value: { approved: signatureOf(s, view(s)) } })
    expect(checkedOn(s, view(s))).toBe('2026-12-05')
    s = reduce(s, { do: 'facts', value: { bleeding: 'yes' } })
    expect(checkedOn(s, view(s))).toBeUndefined()
  })
  test('a completed consultation cannot release an unreadable row or an unfinished scan', () => {
    const s = { ...settled(), personOk: true }
    const before = view(s)
    expect(ready(gateOf(s, before))).toBe(true)
    const dose: Dose = { id: 'book1', dates: [], precision: 'range', antigens: [], label: 'Illegible', from: 'phone' }
    const withRow = reduce(s, { do: 'add', dose })
    expect(gateOf(withRow, view(withRow)).entries).toBe(false)
    const excluded = reduce(withRow, { do: 'edit', id: dose.id, value: { excluded: true } })
    expect(gateOf(excluded, view(excluded)).entries).toBe(true)
    const failed = { ...s, photos: [{ id: 1, status: 'failed' as const }] }
    expect(gateOf(failed, view(failed)).scans).toBe(false)
    const flagged = { ...before, reading: { entries: [], sections: [], blurred: [0], empty: [], loose: [] } }
    expect(gateOf(s, flagged).scans).toBe(false)
    expect(gateOf({ ...s, scansOk: true }, flagged).scans).toBe(true)
    const stopped = reduce(s, { do: 'facts', value: { allergy: 'yes' } })
    expect(ready(gateOf(stopped, view(stopped)))).toBe(false)
  })

  test('a generic confirmation keeps ambiguous dates open until one is explicitly chosen', () => {
    const box = { x: 0, y: 0, w: 1, h: 1 }
    const entry = {
      id: 'photo1t0', page: 0, section: 'dtp' as const, dateLevel: 'check' as const, nameLevel: 'sure' as const,
      dose: { id: 'photo1t0', dates: ['2020-12-05', '2021-12-05'], precision: 'day', antigens: ['T'], label: 'Tetanus' } satisfies Dose,
      dateOptions: [], nameOptions: [], rawDates: [], rawVaccine: '', notes: [], box: { row: box, date: box, vaccine: box },
    }
    expect(needsReview(applyEdit(entry, { confirmed: true }))).toBe(true)
    const corrected = applyEdit(entry, { dates: ['2021-12-05'], precision: 'day' })
    expect(needsReview(corrected)).toBe(false)
    expect(corrected.dose.dates).toEqual(['2021-12-05'])
  })

  test('correcting a phone scan updates the same row and invalidates an approved handout', () => {
    const dose: Dose = { id: 'book1', dates: ['2020-12-05'], precision: 'day', antigens: ['T'], label: 'Tetanus', from: 'phone', photo: 1, reported: true, unsure: true }
    let s = { ...settled(), personOk: true, added: [dose] }
    expect(gateOf(s, view(s)).entries).toBe(false)
    s = reduce(s, { do: 'edit', id: dose.id, value: { dates: ['2021-12-05'], antigens: ['T'], reported: false, confirmed: true } })
    const v = view(s)
    expect(v.rows).toHaveLength(1)
    expect(v.rows[0].dose).toMatchObject({ id: 'book1', photo: 1, dates: ['2021-12-05'], unsure: false })
    expect(gateOf(s, v).entries).toBe(true)
    s = { ...s, approved: signatureOf(s, v) }
    expect(checkedOn(s, v)).toBe(s.visit)
    const next = reduce(s, { do: 'set', value: { pharmacy: 'GE' } })
    expect(checkedOn(next, view(next))).toBeUndefined()
    expect(checkedOn({ ...s, personOk: false }, v)).toBeUndefined()
  })
  test('the person\'s sheet carries the day of the check; an older code without it stays readable', async () => {
    const s = settled(), v = view(s), hand = makeHand(v.result!.groups, undefined, [], 'de', 'ZH', '2026-12-05', [], '2026-12-05')
    expect((await unpack(await pack(hand)))?.checked).toBe('2026-12-05')
    const old = await unpack(await zip([2, 0, 25, '20261205', [], [], []]))
    expect(old).toMatchObject({ visit: '2026-12-05', items: [], given: [] })
    expect(old?.checked).toBeUndefined()
  })
})

describe('the history from every booklet', () => {
  const photos: Photo[] = [{ id: 7, status: 'done' }, { id: 9, status: 'done' }]
  const dose = (id: string, date: string, label: string, antigens: Dose['antigens'], x: Partial<Dose> = {}): Dose => ({ id, dates: [date], precision: 'day', antigens, label, ...x })
  const row = (d: Dose, state: Row['state'] = 'sure'): Row => ({ id: d.id, dose: d, state })
  const rows = [
    row(dose('photo7t1', '1985-03-01', 'DiTe', ['D', 'T'])),
    row(dose('photo9t4', '1985-03-01', 'Td-pur', ['D', 'T'])), // the same dose copied into the second booklet
    row(dose('photo9t5', '2001-05-02', 'dTpa', ['D', 'T', 'P']), 'check'),
    row(dose('added1', '2015-01-10', 'dT', ['D', 'T'], { excluded: true }), 'added'),
    row(dose('phone0', '2020-10-01', 'Grippe', ['FLU'], { reported: true, from: 'phone' }), 'added'),
  ]
  const entries = entriesOf(rows, photos), lines = linesOf(entries)
  test('every entry says where it stands', () => {
    expect(entries.map(e => e.from)).toEqual([{ photo: 1 }, { photo: 2 }, { photo: 2 }, { hand: true }, { phone: true }])
    expect(entries.map(e => e.unsure)).toEqual([false, false, true, false, false])
  })
  test('per disease, oldest first: a dose in two booklets counts once, a dose taken out does not count', () => {
    const t = lines.find(l => l.disease === 'T')!
    expect(t.shots.map(x => x.entry.id)).toEqual(['photo7t1', 'photo9t4', 'photo9t5', 'added1'])
    expect(t.shots[1].twin?.id).toBe('photo7t1')
    expect([t.count, t.last]).toEqual([2, '2001-05-02'])
    expect(lines.find(l => l.disease === 'P')).toMatchObject({ count: 1, last: '2001-05-02' })
    expect(lines.map(l => l.disease)).toEqual(['T', 'D', 'P', 'FLU'])
  })
})

test('the vaccine information quotes only verified passages', () => {
  for (const list of Object.values(INFO)) for (const [, id] of list) expect(PASSAGES[id]).toBeDefined()
  expect(FACT.pregnancy.options.map(o => o.id)).toEqual(['w12', 'w13', 'w32', 'w37'])
})
