/** What healthytravel.ch lists per destination, as read into src/data/generated/travel.json, and the booklet beside it. */
import { describe, expect, test } from 'vitest'
import raw from '../src/data/generated/travel.json' with { type: 'json' }
import { destination, had, pageOf, VAX } from '../src/ui/destination.ts'
import { isCountry } from '../src/ui/trip.ts'

const items = (raw as unknown as { items: Record<string, { all: string[]; some: string[]; part: string[]; t: string; id: string }> }).items

describe('the destination table', () => {
  test('covers the countries a traveller picks, with known vaccinations only', () => {
    expect(Object.keys(items).length).toBeGreaterThan(220)
    for (const [code, x] of Object.entries(items)) {
      expect(isCountry(code), code).toBe(true)
      for (const v of [...x.all, ...x.some, ...x.part]) expect(VAX as readonly string[], `${code} ${v}`).toContain(v)
      expect(x.id).toMatch(/^[0-9A-F-]{36}$/)
      expect(x.t.length).toBeGreaterThan(1)
    }
  })

  test('Ghana: yellow fever for all travellers and at entry, hepatitis A and rabies, typhoid and meningococci for some, malaria', () => {
    const d = destination('GH')!
    expect(d.all).toEqual(expect.arrayContaining(['yf', 'hepa', 'rabies', 'polio']))
    expect(d.some).toEqual(expect.arrayContaining(['typhoid', 'men', 'hepb']))
    expect(d.yf).toMatchObject({ rec: 'all', by: 'who', entry: 'all' })
    expect(d.malaria).toContain('high')
  })

  test('where the Swiss committee says more than the WHO, its own advice is kept, and the region counts', () => {
    const bo = destination('BO')!
    expect(bo.yf).toMatchObject({ by: 'ekrm', rec: 'part', entry: 'area' })
    expect(bo.part).toContain('yf')
  })

  test('a country with no page of its own gives nothing, not a guess', () => {
    expect(destination('VA')).toBeUndefined()
    expect(destination(undefined)).toBeUndefined()
  })

  test('the link opens the country page in the reader’s language', () => {
    const d = destination('GH')!
    expect(pageOf(d, 'de')).toBe(`https://www.healthytravel.ch/de/page?id=${d.id}&t=Ghana`)
    expect(pageOf(d, 'fr')).toMatch(/^https:\/\/www\.healthytravel\.ch\/fr\/page\?id=/)
    expect(pageOf(d, 'en')).toMatch(/^https:\/\/www\.healthytravel\.ch\/page\?id=/)
  })
})

describe('what the booklet already shows', () => {
  const list = [
    { label: 'Stamaril', antigens: ['other' as const], date: '2014-03-02' },
    { label: 'Twinrix 720/20', antigens: ['HAV' as const, 'HBV' as const], date: '2015-01-10' },
    { label: 'Twinrix 720/20', antigens: ['HAV' as const, 'HBV' as const], date: '2015-02-10' },
    { label: 'Havrix 1440', antigens: ['HAV' as const], date: '2015-02-10' },
    { label: 'Tollwut', antigens: ['other' as const] },
  ]
  test('by antigen where the rules know it, by the product’s name otherwise; one date counts once', () => {
    expect(had('yf', list)).toEqual({ count: 1, last: '2014-03-02' })
    expect(had('hepa', list)).toEqual({ count: 2, last: '2015-02-10' })
    expect(had('hepb', list)).toEqual({ count: 2, last: '2015-02-10' })
    expect(had('rabies', list)).toEqual({ count: 1 })
    expect(had('typhoid', list)).toEqual({ count: 0 })
  })
})
