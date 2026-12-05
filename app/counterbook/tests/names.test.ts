/** The person's name: typed in the profile if the person wants, carried in the code, filled in at the counter. */
import { describe, expect, test } from 'vitest'
import { CANTONS } from '../src/engine/index.ts'
import { packIntake, unpackIntake, type Intake } from '../src/ui/intake.ts'
import { cleanName } from '../src/ui/diary.ts'
import { zip } from '../src/ui/hand.ts'
import { initial, reduce, view } from '../src/ui/state.ts'

const base: Intake = { lang: 'de', age: 45, canton: 'ZH', facts: {}, want: [] }

describe('the name in the customer code', () => {
  test('travels with the code and fills the counter', async () => {
    const x = await unpackIntake(await packIntake({ ...base, firstName: 'Anna', name: 'Muster-Keller' }))
    expect(x).toMatchObject({ firstName: 'Anna', name: 'Muster-Keller', age: 45, canton: 'ZH' })
    const s = reduce(initial(), { do: 'intake', value: { birth: '1981-06-05', residence: 'ZH', facts: {}, focus: [], firstName: x!.firstName, name: x!.name } })
    expect([view(s).firstName, view(s).name]).toEqual(['Anna', 'Muster-Keller'])
  })

  test('with the booklet, the doses and the trip it still reads; without a name the code is as before', async () => {
    const book = [{ label: 'Boostrix', antigens: ['D' as const, 'T' as const, 'P' as const], date: '2019-03-12', precision: 'day' as const, photo: 1 }]
    const full = await unpackIntake(await packIntake({ ...base, book, trip: { country: 'GH', where: 'Volta-Region', kinds: [] }, name: 'Muster' }))
    expect(full).toMatchObject({ name: 'Muster', book: [{ label: 'Boostrix' }], trip: { country: 'GH' } })
    expect(full?.firstName).toBeUndefined()
    // a code without a name is exactly the code made before names existed
    expect(await packIntake({ ...base, book })).toBe(await zip([1, 0, 45, 0, CANTONS.indexOf('ZH'), [], [], [], [['Boostrix', 'D.T.P', '2019-03-12', 0, 0, 1]]]))
    const none = await unpackIntake(await packIntake(base))
    expect(none && 'firstName' in none).toBe(false)
    expect(none && 'name' in none).toBe(false)
  })

  test('the counter keeps no name when none came', () => {
    const s = reduce(initial(), { do: 'intake', value: { birth: '1981-06-05', residence: 'ZH', facts: {}, focus: [] } })
    expect([view(s).firstName, view(s).name]).toEqual(['', ''])
  })

  test('a damaged or forged name is cleaned or dropped, the rest of the code still counts', async () => {
    const forged = await zip([1, 0, 45, 0, CANTONS.indexOf('ZH'), [], [], [], [], [], [{ x: 1 }, `  Anna\u0000\n  ${'x'.repeat(100)}  `]])
    const x = await unpackIntake(forged)
    expect(x?.age).toBe(45)
    expect(x?.firstName).toBeUndefined()
    expect(x?.name).toBe(`Anna ${'x'.repeat(55)}`)
    expect((await unpackIntake(await zip([1, 0, 45, 0, CANTONS.indexOf('ZH'), [], [], [], [], [], 'Anna'])))?.firstName).toBeUndefined()
  })

  test('cleanName: one line, at most 60 characters, nothing when empty', () => {
    expect(cleanName('  Jean-Luc   Müller ')).toBe('Jean-Luc Müller')
    expect(cleanName('Zoë Favre')).toBe('Zoë Favre')
    expect(cleanName('   ')).toBeUndefined()
    expect(cleanName(42)).toBeUndefined()
    expect(cleanName('y'.repeat(80))).toHaveLength(60)
  })
})
