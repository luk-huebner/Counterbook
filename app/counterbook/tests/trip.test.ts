/** A trip abroad: the country and where exactly in it, carried from the profile, opened from the question box. */
import { describe, expect, test } from 'vitest'
import { PASSAGES } from '../src/data/passages.ts'
import { countries, countryIn, daysLeft, POINTS, TRAVEL_PAY, type Trip } from '../src/ui/trip.ts'
import { packIntake, unpackIntake } from '../src/ui/intake.ts'
import { initial, reduce } from '../src/ui/state.ts'
import { understand } from '../src/ui/ask.ts'

describe('the destination', () => {
  test('a country named in the question, in any of the three languages; the longest name wins', () => {
    expect(countryIn('Reise nach Ghana im Januar, Volta-Region')).toBe('GH')
    expect(countryIn('voyage au Sénégal en février')).toBe('SN')
    expect(countryIn('trip to India for a month')).toBe('IN')
    expect(countryIn('Reise nach Nigeria')).toBe('NG')
    expect(countryIn('Ferien in Guinea-Bissau')).toBe('GW')
    expect(countryIn('Grippeimpfung, keine Reise')).toBeUndefined()
  })
  test('every country has a name; Switzerland is not abroad', () => {
    const list = countries('de')
    expect(list.length).toBeGreaterThan(200)
    expect(list.some(c => c.code === 'CH')).toBe(false)
    expect(list.find(c => c.code === 'GH')?.name).toBe('Ghana')
  })
  test('days until departure; nothing for a date in the past', () => {
    expect(daysLeft({ leave: '2027-01-12', kinds: [] }, '2026-12-05')).toBe(38)
    expect(daysLeft({ leave: '2026-11-01', kinds: [] }, '2026-12-05')).toBeUndefined()
  })
})

describe('what the plan says about travellers', () => {
  test('only verified sentences', () => {
    for (const x of POINTS) for (const id of x.passages) expect(PASSAGES[id]).toBeDefined()
    for (const id of TRAVEL_PAY) expect(PASSAGES[id]).toBeDefined()
  })
  test('a sentence is marked only for what the person said that it speaks of', () => {
    const fits = (trip: Trip) => Object.fromEntries(POINTS.map(x => [x.id, x.fits(trip)]))
    expect(fits({ kinds: [] })).toEqual({ hepa: [], hepb: [], mening: [], polio: [], dt: [], rabies: [] })
    expect(fits({ length: 'long', kinds: ['people', 'animals', 'care'] })).toEqual({ hepa: [], hepb: ['people', 'long'], mening: ['long'], polio: [], dt: ['care'], rabies: ['animals'] })
  })
})

describe('the trip travels with the customer\'s code', () => {
  const base = { lang: 'fr' as const, age: 34, canton: 'VD' as const, facts: {}, want: [] }
  const trip: Trip = { country: 'GH', where: 'Accra, puis région de la Volta', leave: '2027-01-12', length: 'long', kinds: ['people', 'rural'] }
  test('kept as said, also without doses or booklet entries', async () => {
    expect((await unpackIntake(await packIntake({ ...base, trip })))?.trip).toEqual({ ...trip, kinds: ['rural', 'people'] })
  })
  test('at the counter the trip is there to look at', async () => {
    const x = (await unpackIntake(await packIntake({ ...base, trip })))!
    const s = reduce(initial(), { do: 'intake', value: { birth: '1992-06-05', residence: x.canton, facts: {}, focus: [], trip: x.trip } })
    expect(s.trip).toMatchObject({ country: 'GH', length: 'long' })
  })
})

test('a trip named in the question box opens the trip with its country', () => {
  const text = 'Reise nach Ghana im Januar'
  const s = reduce(initial(), { do: 'ask', text, asked: understand(text, '2026-12-05') })
  expect(s.trip).toEqual({ kinds: [], country: 'GH' })
})
