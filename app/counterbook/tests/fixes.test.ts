/** The errors an independent check found on 5 December 2026, one test each, so that they stay fixed. */
import { describe, expect, test } from 'vitest'
import { analyse, FACTS, type Antigen, type Canton, type Dose, type Facts, type GroupId, type Person } from '../src/engine/index.ts'
import { reduce, type State } from '../src/ui/state.ts'

const VISIT = '2026-12-05'
let n = 0
const dose = (date: string, antigens: Antigen[]): Dose => ({ id: `f${++n}`, dates: [date], precision: 'day', antigens, label: antigens.join('-') })
const healthy = (facts: Facts = {}): Facts => ({ ...Object.fromEntries(FACTS.map(f => [f.id, 'no'])), ticks: 'yes', chickenpox: 'yes', ...facts })
const person = (birth: string, x: Partial<Person> = {}, canton: Canton = 'BS'): Person => ({ birth, pharmacy: canton, residence: canton, visit: VISIT, record: 'booklet', facts: healthy(), doses: [], ...x })
const ask = (p: Person, g: GroupId) => analyse(p).groups.find(x => x.group === g)!
const plan = (p: Person, id = 'soon') => analyse(p).plans.find(x => x.id === id)!
const visits = (p: Person, id = 'soon') => plan(p, id).visits.map(v => `${v.date} ${v.items.map(i => `${i.group}:${i.dose.k === 'plan.laterDose' ? (i.dose.p!.x as { k: string }).k : i.dose.k}`).join(' ')}`)
const DTP5 = ['1962-03-01', '1962-05-01', '1963-03-01', '1975-03-01', '1996-03-01'].map(d => dose(d, ['D', 'T']))

describe('pregnancy and babies', () => {
  test('a pertussis dose given in this pregnancy is not asked for again', () => {
    const r = ask(person('1994-11-01', { sex: 'f', facts: healthy({ pregnancy: 'w32' }), doses: [...['1995-01-01', '1995-03-01', '1996-01-01', '2000-01-01'].map(d => dose(d, ['D', 'T', 'P', 'IPV'])), dose('2026-10-20', ['D', 'T', 'P'])] }), 'dtp')
    expect(r.due).toMatchObject({ status: 'ok', headline: { k: 'head.pregnancyDone' } })
  })
  test('without a basic series the whole series is listed, not one dose', () => {
    expect(ask(person('1994-11-01', { sex: 'f', facts: healthy({ pregnancy: 'w13' }) }), 'dtp').due).toMatchObject({ status: 'booster', doses: 3, give: { k: 'give.dtpaIpv' } })
  })
  test('a baby in the family brings pertussis even without any tetanus dose', () => {
    expect(ask(person('1990-01-01', { facts: healthy({ baby: 'yes' }) }), 'dtp').due).toMatchObject({ status: 'catchup', give: { k: 'give.dtpaIpv' } })
  })
})

describe('diphtheria, tetanus, polio', () => {
  test('missing polio doses are not "up to date"', () => {
    const r = ask(person('1960-01-01', { doses: [...DTP5.slice(0, 4), dose('2020-03-01', ['D', 'T'])] }), 'dtp')
    expect(r.due).toMatchObject({ status: 'catchup', headline: { k: 'head.polioMissing' } })
  })
  test('the same dose entered twice counts once', () => {
    const once = ask(person('1960-01-01', { doses: DTP5 }), 'dtp').due, twice = ask(person('1960-01-01', { doses: [...DTP5, dose('1996-03-01', ['D', 'T'])] }), 'dtp').due
    expect([twice.status, twice.headline, twice.doses]).toEqual([once.status, once.headline, once.doses])
  })
  test('FR and VD: no polio combinations; a booster without polio is named as the way out', () => {
    const fr = ask(person('1956-06-01', { doses: [...DTP5, ...['1962-03-01', '1962-05-01', '1963-03-01'].map(d => dose(d, ['IPV']))] }, 'FR'), 'dtp')
    expect(fr.due).toMatchObject({ give: { k: 'give.dtpaOnly' }, want: ['dtpa-only'] })
    expect(fr.permission.verdict).toBe('yes')
    const noPolio = ask(person('1956-06-01', { doses: DTP5 }, 'VD'), 'dtp')
    expect(noPolio.permission.verdict).toBe('doctor')
    expect(noPolio.permission.reasons.map(x => x.k)).toContain('perm.ipvInstead')
  })
})

// Footnote 3 to table 4: without proof, probably vaccinated means one dose and the antibodies; otherwise as never vaccinated.
describe('tetanus without a booklet', () => {
  const noBooklet = (answer?: string) => {
    const facts = healthy(answer ? { tetanusSaid: answer } : {})
    if (!answer) delete facts.tetanusSaid
    return person('1986-06-01', { record: 'none', facts })
  }
  const dtpDates = (p: Person) => plan(p).visits.filter(v => v.items.some(i => i.group === 'dtp')).map(v => v.date)
  test('until the question is answered the status stays open and the question is asked', () => {
    expect(ask(noBooklet(), 'dtp').due).toMatchObject({ status: 'info', headline: { k: 'head.noRecord' } })
    expect(analyse(noBooklet()).questions.find(q => q.fact === 'tetanusSaid')?.changes).toContain('dtp')
  })
  test('vaccinated before but no proof: one dose today, then the antibodies decide', () => {
    const r = ask(noBooklet('yes'), 'dtp')
    expect(r.due).toMatchObject({ status: 'catchup', headline: { k: 'head.tetanusSaid' }, doses: 1, from: VISIT, give: { k: 'give.dtIpv' } })
    expect(r.due.primary).toBeFalsy()
    expect(r.due.notes.map(x => x.k)).toContain('note.tetanusAntibodies')
    expect(r.due.cites.map(x => ('id' in x ? x.id : x.canton))).toContain('dtpUnknown')
    expect([r.payment.now, r.payment.later]).toEqual(['order', 'order'])
    expect(dtpDates(noBooklet('yes'))).toEqual([VISIT])
  })
  test('no or not known: as never vaccinated, three doses, started on a doctor\'s order', () => {
    const r = ask(noBooklet('no'), 'dtp')
    expect(r.due).toMatchObject({ status: 'catchup', headline: { k: 'head.tetanusNone' }, doses: 3, primary: true, give: { k: 'give.dtIpv' }, giveNext: { k: 'give.dtIpv' } })
    expect(r.due.cites.map(x => ('id' in x ? x.id : x.canton))).toContain('dtpUnknownAlt')
    // a basic series needs a doctor's order in every canton, so it is listed for the doctor, not in the pharmacy's plan
    expect([r.permission.verdict, r.payment.now, r.payment.later]).toEqual(['order', 'order', 'order'])
    expect(dtpDates(noBooklet('no'))).toEqual([])
    expect(analyse(noBooklet('no')).elsewhere.map(i => i.group)).toContain('dtp')
  })
  test('a booklet without any tetanus dose is not changed and not asked', () => {
    expect(ask(person('1986-06-01', { facts: healthy({ tetanusSaid: 'yes' }) }), 'dtp').due).toMatchObject({ status: 'catchup', headline: { k: 'head.noTetanus' }, doses: 3 })
    const facts = healthy()
    delete facts.tetanusSaid
    expect(analyse(person('1986-06-01', { facts })).questions.some(q => q.fact === 'tetanusSaid')).toBe(false)
  })
})

describe('pneumococcal', () => {
  test('nothing more after PCV20, nothing to pay shown', () => expect(ask(person('1955-01-01', { doses: [dose('2025-01-01', ['PCV20'])] }), 'pneumo').due.status).toBe('ok'))
  test('18 to 64 with a listed illness: paid from 2027, the passage of July 2026 counts', () => {
    const r = ask(person('1976-06-01', { facts: healthy({ copd: 'gold34' }) }), 'pneumo')
    expect([r.due.status, r.payment.now, r.payment.later]).toEqual(['catchup', 'order', 'covered'])
  })
  test('Zurich gives only PCV21 at 18 to 64', () => {
    const r = ask(person('1976-06-01', { facts: healthy({ copd: 'gold34' }) }, 'ZH'), 'pneumo')
    expect([r.due.give?.k, r.due.want, r.permission.verdict]).toEqual(['give.pneumo21', ['pneumo-21'], 'yes'])
  })
  test('16 or 17 with a risk: PCV15 or PCV20 outside the licence, never paid, not in Zurich', () => {
    const bs = ask(person('2009-06-01', { facts: healthy({ spleen: 'missing' }) }), 'pneumo'), zh = ask(person('2009-06-01', { facts: healthy({ spleen: 'missing' }) }, 'ZH'), 'pneumo')
    expect([bs.due.give?.k, bs.permission.verdict, bs.payment.now, bs.payment.later]).toEqual(['give.pneumoTeen', 'check', 'never', 'never'])
    expect(zh.permission.verdict).toBe('doctor')
  })
})

describe('meningococcal: two vaccines with their own clocks', () => {
  const noTicks = healthy({ ticks: 'no' })
  test('a teenager gets ACWY once and B twice', () => expect(visits(person('2009-06-01', { facts: noTicks }))).toEqual(['2026-12-05 mening:give.menA mening:give.menB', '2027-01-05 mening:give.menB']))
  test('B ten days ago: ACWY today, B a month later', () => expect(visits(person('2009-06-01', { facts: noTicks, doses: [dose('2026-11-25', ['MenB'])] }))).toEqual(['2026-12-05 mening:give.menA', '2026-12-25 mening:give.menB']))
  test('recruit after ACWY: B is still missing', () => expect(ask(person('2006-06-01', { facts: healthy({ menExposure: 'recruit' }), doses: [dose('2024-03-01', ['MenACWY'])] }), 'mening').due).toMatchObject({ status: 'catchup', give: { k: 'give.menB' } }))
  test('no dose after the day before the 20th birthday', () => expect(plan(person('2007-01-10', { facts: noTicks }), 'insured').visits.every(v => v.date <= '2027-01-09')).toBe(true))
  test('contact with a case: doctor first, paid with an order', () => {
    const r = ask(person('1996-06-01', { facts: healthy({ menExposure: 'case' }) }), 'mening')
    expect([r.permission.verdict, r.payment.now, r.payment.later]).toEqual(['doctor', 'order', 'order'])
  })
})

describe('TBE', () => {
  const tbe = (dates: string[]) => ask(person('1980-01-01', { doses: dates.map(d => dose(d, ['TBE'])) }), 'tbe').due
  test('three doses within five weeks are not complete for ten years', () => expect(tbe(['2025-01-01', '2025-01-15', '2025-02-05'])).toMatchObject({ status: 'info', headline: { k: 'head.tbeEarly' } }))
  // the plan shortens the first interval to 14 days, not less: a second dose after 7 days does not count
  test('a dose 7 days after the first does not count', () => expect(tbe(['2026-01-01', '2026-01-08', '2026-01-22'])).toMatchObject({ status: 'catchup', doses: 1 }))
})

describe('cantons decide where, insurance decides who pays', () => {
  test('without a booklet the canton still allows it; only the payment needs an order', () => {
    const r = ask(person('1956-06-01', { record: 'none' }), 'zoster')
    expect([r.permission.verdict, r.payment.now, r.payment.later]).toEqual(['yes', 'order', 'order'])
  })
  test('pregnancy in a canton without a rule on it: allowed, timing with a doctor', () => {
    const r = ask(person('1996-06-01', { sex: 'f', facts: healthy({ pregnancy: 'w13' }) }), 'flu')
    expect([r.permission.verdict, r.payment.later]).toEqual(['yes', 'order'])
  })
  test('Vaud: a first dose is never called a follow-up dose', () => expect(ask(person('1981-06-01', {}, 'VD'), 'zoster').permission.verdict).toBe('doctor'))
  test('Neuchâtel, shingles under 65: the disagreement with pharmaSuisse is shown', () => {
    expect(ask(person('1962-06-01', { facts: healthy({ asthma: 'severe' }) }, 'NE'), 'zoster').permission.conflicts.map(c => c.text.k)).toEqual(['conflict.pharmasuisseAge'])
  })
  test('open questions: payment is "clarify", never "pay yourself"', () => {
    const r = ask(person('1971-06-01', { facts: {} }), 'zoster')
    expect([r.due.status, r.payment.now, r.payment.later]).toEqual(['info', 'check', 'check'])
  })
  test('a plan with an item to clarify says so', () => {
    const p = plan(person('1956-06-01', { doses: [dose('2026-01-15', ['PCV13'])] }))
    expect([p.selfPaid > 0, p.toCheck]).toEqual([true, 1])
  })
})

describe('the screen', () => {
  test('a booklet typed in by hand counts as a booklet, one told from memory does not', () => {
    const s = { record: 'none', added: [] } as unknown as State
    expect(reduce(s, { do: 'add', dose: dose('1996-03-01', ['D', 'T']) }).record).toBe('booklet')
    expect(reduce(s, { do: 'add', dose: { ...dose('1996-03-01', ['D', 'T']), reported: true } }).record).toBe('none')
  })
  test('entries dated before birth are listed as not counted', () => {
    const r = analyse(person('1980-01-01', { doses: [{ ...dose('1979-05-01', ['D', 'T']), id: 'early' }] }))
    expect(r.ignored).toEqual(['early'])
  })
})
