import { describe, expect, test } from 'vitest'
import { analyse, FACTS, type Antigen, type Canton, type Dose, type Facts, type GroupId, type Person } from '../src/engine/index.ts'
import { tetanusNeed } from '../src/engine/groups.ts'
import { addYears, addDays } from '../src/engine/dates.ts'

const VISIT = '2026-12-05'
let n = 0
const dose = (date: string, antigens: Antigen[], x: Partial<Dose> = {}): Dose => ({ id: `t${++n}`, dates: [date], precision: 'day', antigens, label: antigens.join('-'), ...x })
/** Everything answered with "no" unless given. */
const healthy = (facts: Facts = {}): Facts => ({ ...Object.fromEntries(FACTS.map(f => [f.id, 'no'])), ticks: 'yes', chickenpox: 'yes', ...facts })
const person = (birth: string, x: Partial<Person> = {}): Person => ({ birth, pharmacy: 'ZH', visit: VISIT, record: 'booklet', facts: healthy(), doses: [], ...x })
const ask = (p: Person, g: GroupId) => analyse(p).groups.find(x => x.group === g)!
const bornYearsAgo = (years: number) => addYears(VISIT, -years)

describe('tetanus, table 4 of the vaccination plan', () => {
  test.each([
    // age at first dose, doses, missing
    [0, 6, 0], [0, 5, 0], [0, 3, 2], [0, 2, 3], [3, 4, 0], [3, 3, 1], [3, 2, 2], [3, 1, 3], [30, 3, 0], [30, 2, 1], [30, 1, 2],
  ])('first dose at %i, %i doses: %i missing', (age, count, missing) => expect(tetanusNeed(age, count).missing).toBe(missing))
  test('four doses from infancy need one more, two if long ago', () => {
    expect(tetanusNeed(0, 4, false)).toEqual({ missing: 1, complete: false })
    expect(tetanusNeed(0, 4, true)).toEqual({ missing: 2, complete: false })
  })

  const adult = (age: number, lastYearsAgo: number) => {
    const birth = addDays(bornYearsAgo(age), -100), last = addDays(addYears(VISIT, -lastYearsAgo), -1)
    return person(birth, { doses: [dose(addYears(last, -2), ['D', 'T', 'IPV']), dose(addYears(last, -1), ['D', 'T', 'IPV']), dose(last, ['D', 'T', 'IPV'])] })
  }
  test.each([
    [40, 9, 'ok'], [40, 19, 'booster'], [50, 19, 'ok'], [50, 20, 'booster'], [70, 4, 'ok'], [80, 11, 'booster'], [70, 19, 'ok'], [70, 20, 'booster'],
  ])('age %i, last dose %i years ago: %s', (age, ago, status) => expect(ask(adult(age, ago), 'dtp').due.status).toBe(status))
  test('25-year-olds need one dose with pertussis', () => {
    const r = ask(person('2001-06-01', { doses: ['2001-08-01', '2001-10-01', '2001-12-01', '2003-02-01', '2006-06-01', '2013-06-01'].map(d => dose(d, ['D', 'T', 'P', 'IPV'])) }), 'dtp')
    expect(r.due).toMatchObject({ status: 'booster', from: '2026-06-01', give: { k: 'give.dtpa' } })
  })
  test('65 and older, last dose before 65: 20 years, the disagreement is shown', () => {
    const r = ask(adult(70, 12), 'dtp')
    expect(r.due.status).toBe('ok')
    expect(r.due.conflicts.map(c => c.text.k)).toEqual(['conflict.dt65'])
  })
  test('no dose and a booklet: basic series, only on a doctor’s order', () => {
    const r = ask(person('1980-01-01'), 'dtp')
    expect(r.due).toMatchObject({ status: 'catchup', doses: 3, primary: true })
    expect(r.permission.verdict).toBe('order')
  })
  test('pertussis in every pregnancy from week 13', () => {
    const doses = [dose('1995-01-01', ['D', 'T', 'P', 'IPV']), dose('1995-03-01', ['D', 'T', 'P', 'IPV']), dose('1996-01-01', ['D', 'T', 'P', 'IPV']), dose('2000-01-01', ['D', 'T', 'P', 'IPV']), dose('2025-01-01', ['D', 'T', 'P'])]
    const at = (w: string) => ask(person('1994-11-01', { sex: 'f', doses, facts: healthy({ pregnancy: w }) }), 'dtp').due
    expect(at('w12')).toMatchObject({ status: 'none', headline: { k: 'head.pertussis13' } })
    expect(at('w13')).toMatchObject({ status: 'booster', give: { k: 'give.dtpa' } })
  })
})

describe('flu and Covid-19', () => {
  test('flu from the 65th birthday', () => {
    expect(ask(person('1961-12-05'), 'flu').due.status).toBe('booster')
    expect(ask(person('1961-12-06'), 'flu').due.status).toBe('none')
  })
  test('high dose is preferred from 75, or from 65 with a risk', () => {
    expect(ask(person('1951-12-05'), 'flu').due.give?.k).toBe('give.fluHigh')
    expect(ask(person('1958-01-01'), 'flu').due.give?.k).toBe('give.flu')
    expect(ask(person('1958-01-01', { facts: healthy({ copd: 'gold2' }) }), 'flu').due.give?.k).toBe('give.fluHigh')
  })
  test('a dose of this season is enough', () => expect(ask(person('1950-01-01', { doses: [dose('2026-10-20', ['FLU'])] }), 'flu').due.status).toBe('ok'))
  test('Covid-19 needs six months since the last dose', () => {
    expect(ask(person('1950-01-01', { doses: [dose('2026-07-10', ['COV'])] }), 'covid').due).toMatchObject({ status: 'booster', from: '2027-01-10' })
    expect(ask(person('1950-01-01', { doses: [dose('2025-11-10', ['COV'])] }), 'covid').due).toMatchObject({ status: 'booster' })
  })
  test('a healthy 40-year-old may have flu on request, nobody calls it due', () => {
    expect(ask(person('1986-01-01'), 'flu').due).toMatchObject({ status: 'none', headline: { k: 'head.onRequest' } })
    expect(ask(person('1986-01-01'), 'flu').payment.now).toBe('never')
  })
})

describe('the example from the opening talk: 55 years, flu and shingles', () => {
  test('without answers the tool asks instead of guessing', () => {
    const r = analyse(person('1971-06-01', { facts: {} }))
    for (const g of ['flu', 'zoster'] as const) {
      const x = r.groups.find(y => y.group === g)!
      expect(x.due.status).toBe('info')
      expect(x.blocking.length).toBeGreaterThan(0)
    }
  })
  test('healthy: neither is recommended', () => {
    const r = analyse(person('1971-06-01'))
    expect(r.groups.filter(g => ['flu', 'zoster'].includes(g.group)).map(g => g.due.status)).toEqual(['none', 'none'])
  })
  test('with methotrexate both are recommended, and only a doctor may order them', () => {
    const r = analyse(person('1971-06-01', { facts: healthy({ drugs: 'low' }) }))
    const flu = r.groups.find(g => g.group === 'flu')!, zoster = r.groups.find(g => g.group === 'zoster')!
    expect(flu.due.status).toBe('booster')
    expect(zoster.due).toMatchObject({ status: 'catchup', doses: 2 })
    expect(zoster.permission.verdict).not.toBe('yes')
    expect(r.questions).toEqual([])
  })
})

describe('flu and diabetes', () => {
  // the plan names diabetes as an example, the insurance document asks for an effect on heart, lungs or kidneys
  test('recommended with any diabetes, the bill is certain only when organs are affected', () => {
    for (const d of ['controlled', 'high', 'type1', 'unknown']) {
      const g = ask(person('1971-12-05', { facts: healthy({ diabetes: d }) }), 'flu')
      expect([d, g.due.status, g.due.basis, g.payment.later]).toEqual([d, 'booster', 'risk', 'check'])
    }
    expect(ask(person('1971-12-05', { facts: healthy({ diabetes: 'organ' }) }), 'flu')).toMatchObject({ due: { status: 'booster' }, payment: { later: 'covered' } })
    expect(ask(person('1955-12-05', { facts: healthy({ diabetes: 'controlled' }) }), 'flu')).toMatchObject({ due: { basis: 'age' }, payment: { later: 'covered' } })
    expect(ask(person('1971-12-05', { facts: healthy() }), 'flu').due.status).toBe('none')
  })
})

describe('shingles, RSV, pneumococcal', () => {
  test('shingles from 65, two doses two months apart', () => {
    expect(ask(person('1961-12-05'), 'zoster').due).toMatchObject({ status: 'catchup', doses: 2 })
    expect(ask(person('1961-12-06'), 'zoster').due.status).toBe('none')
    expect(ask(person('1955-01-01', { doses: [dose('2026-11-05', ['ZOS'])] }), 'zoster').due).toMatchObject({ status: 'catchup', from: '2027-01-05' })
    expect(ask(person('1955-01-01', { doses: [dose('2026-01-05', ['ZOS']), dose('2026-03-05', ['ZOS'])] }), 'zoster').due.status).toBe('ok')
  })
  test('under 50 only with a severely weakened immune system', () => {
    expect(ask(person('1990-01-01', { facts: healthy({ drugs: 'high' }) }), 'zoster').due.status).toBe('catchup')
    expect(ask(person('1990-01-01', { facts: healthy({ diabetes: 'controlled' }) }), 'zoster').due.status).toBe('none')
  })
  test('RSV from 75 for everyone, 65 to 74 with high risk, and never paid', () => {
    expect(ask(person('1951-12-05'), 'rsv')).toMatchObject({ due: { status: 'catchup' }, payment: { now: 'never', later: 'never' } })
    expect(ask(person('1951-12-06'), 'rsv').due.status).toBe('none')
    expect(ask(person('1956-01-01', { facts: healthy({ copd: 'gold34' }) }), 'rsv').due.status).toBe('catchup')
    expect(ask(person('1951-01-01', { doses: [dose('2024-11-01', ['RSV'])] }), 'rsv').due.status).toBe('ok')
  })
  test('pneumococcal: one dose, also after the old vaccine', () => {
    expect(ask(person('1955-01-01'), 'pneumo').due).toMatchObject({ status: 'catchup', doses: 1 })
    expect(ask(person('1955-01-01', { doses: [dose('2020-01-01', ['PPV23'])] }), 'pneumo').due).toMatchObject({ status: 'catchup', doses: 1 })
    expect(ask(person('1955-01-01', { doses: [dose('2026-06-01', ['PPV23'])] }), 'pneumo').due).toMatchObject({ status: 'catchup', from: '2027-06-01' })
    expect(ask(person('1955-01-01', { doses: [dose('2025-06-01', ['PCV20'])] }), 'pneumo').due.status).toBe('ok')
  })
})

describe('TBE and meningococcal', () => {
  test('TBE: a started series continues, boosters every ten years', () => {
    const t = (...d: string[]) => ask(person('1985-01-01', { doses: d.map(x => dose(x, ['TBE'])) }), 'tbe').due
    expect(t()).toMatchObject({ status: 'catchup', doses: 3 })
    expect(t('2010-03-01')).toMatchObject({ status: 'catchup', doses: 2, from: '2010-04-01' })
    expect(t('2010-03-01', '2010-04-01')).toMatchObject({ status: 'catchup', doses: 1, from: '2010-09-01' })
    expect(t('2016-03-01', '2016-04-01', '2016-12-05')).toMatchObject({ status: 'booster', from: '2026-12-05' })
    expect(t('2016-03-01', '2016-04-01', '2016-12-06')).toMatchObject({ status: 'ok', from: '2026-12-06' })
  })
  test('no contact with ticks: not needed; unknown: ask', () => {
    expect(ask(person('1985-01-01', { facts: healthy({ ticks: 'no' }) }), 'tbe').due.status).toBe('none')
    const open = healthy(); delete open.ticks
    expect(ask(person('1985-01-01', { facts: open }), 'tbe').due.status).toBe('info')
  })
  test('meningococcal until the day before the 20th birthday', () => {
    expect(ask(person('2006-12-06'), 'mening').due).toMatchObject({ status: 'catchup', until: '2026-12-05' })
    expect(ask(person('2006-12-05'), 'mening').due.status).toBe('none')
  })
})

describe('uncertain entries', () => {
  const three = (x: Partial<Dose>) => person('1960-01-01', { doses: [dose('1990-01-01', ['D', 'T', 'IPV'], x), dose('2005-01-01', ['D', 'T', 'IPV']), dose('2015-01-01', ['D', 'T', 'IPV'])] })
  test('a dose from memory only matters if it changes the answer', () => {
    const r = ask(three({ reported: true }), 'dtp')
    expect(r.due).toMatchObject({ status: 'info', headline: { k: 'head.entry' } })
    expect(r.doubts[0].branches.map(b => b.status)).toEqual(['ok', 'catchup'])
    expect(ask(three({}), 'dtp').doubts).toEqual([])
  })
  test('two readings of a date that give the same answer do not bother anybody', () => {
    expect(ask(three({ dates: ['1990-01-01', '1990-01-07'] }), 'dtp').doubts).toEqual([])
  })
  test('two readings that change the answer are shown with both results', () => {
    const p = person('1985-01-01', { doses: [dose('2014-01-01', ['TBE']), dose('2014-02-01', ['TBE']), dose('2014-09-01', ['TBE'], { dates: ['2014-09-01', '2019-09-01'] })] })
    const r = ask(p, 'tbe')
    expect(r.due.status).toBe('info')
    expect(r.doubts[0].branches.map(b => b.status)).toEqual(['booster', 'ok'])
  })
  test('a page nobody photographed is not "no dose"', () => {
    expect(ask(person('1985-01-01', { missing: ['tbe'] }), 'tbe').due).toMatchObject({ status: 'info', headline: { k: 'head.pageMissing' } })
  })
})

describe('where and who pays', () => {
  const where = (g: GroupId, pharmacy: Canton, x: Partial<Person> = {}) => ask(person('1955-01-01', { pharmacy, ...x }), g).permission.verdict
  test('the pharmacy’s canton decides, not the home canton', () => {
    expect(where('rsv', 'ZH', { residence: 'SG' })).toBe('yes')
    expect(where('rsv', 'SG', { residence: 'ZH' })).toBe('doctor')
  })
  test('follow-up doses only in Vaud', () => {
    expect(where('zoster', 'VD')).toBe('doctor')
    expect(where('zoster', 'VD', { doses: [dose('2026-06-01', ['ZOS'])] })).toBe('yes')
  })
  test('shingles in Neuchâtel from 65 only', () => {
    expect(ask(person('1966-01-01', { pharmacy: 'NE', facts: healthy({ drugs: 'low' }) }), 'zoster').permission.verdict).toBe('doctor')
    expect(where('zoster', 'NE')).toBe('yes')
  })
  test('a doctor’s order is needed this year, no longer from January', () => {
    expect(ask(person('1955-01-01'), 'zoster').payment).toMatchObject({ now: 'order', later: 'covered' })
  })
  test('under 16 nothing is given in the pharmacy', () => {
    const r = analyse(person('2012-01-01'))
    expect(r.stop.map(s => s.k)).toContain('stop.under16')
    expect(r.groups.every(g => g.permission.verdict === 'doctor')).toBe(true)
  })
  test('the planner keeps intervals and can wait for January', () => {
    const r = analyse(person('1955-01-01', { doses: [dose('2026-11-05', ['ZOS'])] }))
    const soon = r.plans.find(p => p.id === 'soon')!, insured = r.plans.find(p => p.id === 'insured')!
    expect(soon.visits[0].date).toBe(VISIT)
    for (const v of soon.visits) for (const i of v.items) expect(i.from <= v.date).toBe(true)
    expect(insured.selfPaid).toBeLessThan(soon.selfPaid)
  })
})
