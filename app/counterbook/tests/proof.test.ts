/** After a vaccination: on the profile by the pharmacy's code or by the person, with a photo of the confirmation; seen at the next visit. */
import { describe, expect, test } from 'vitest'
import { CANTONS, GROUPS } from '../src/engine/index.ts'
import { packIntake, unpackIntake, type Intake } from '../src/ui/intake.ts'
import { fromPharmacy, merge, phoneDose, type DiaryDose } from '../src/ui/diary.ts'
import { zip } from '../src/ui/hand.ts'
import { initial, reduce, view } from '../src/ui/state.ts'

const base: Intake = { lang: 'de', age: 70, canton: 'ZH', facts: {}, want: [] }

describe('a vaccination on the profile, at the next visit', () => {
  test('the code says which dose has a photo of the confirmation and which came from a pharmacy', async () => {
    const doses = [
      { group: 'flu' as const, date: '2026-10-20', by: 'pharmacy' as const },
      { group: 'covid' as const, date: '2026-11-02', by: 'me' as const, proof: true },
      { group: 'pneumo' as const, date: '2026-11-15', by: 'me' as const },
    ]
    const x = await unpackIntake(await packIntake({ ...base, doses }))
    expect(x?.doses).toEqual([
      { group: 'flu', date: '2026-10-20', by: 'pharmacy' },
      { group: 'covid', date: '2026-11-02', by: 'me', proof: true },
      { group: 'pneumo', date: '2026-11-15', by: 'me' },
    ])
  })

  test('without a photo the code is exactly as before', async () => {
    const doses: DiaryDose[] = [{ group: 'flu', date: '2026-11-01', by: 'me' }]
    expect(await packIntake({ ...base, doses })).toBe(await zip([1, 0, 70, 0, CANTONS.indexOf('ZH'), [], [], [[GROUPS.indexOf('flu'), '2026-11-01', 0, 0]]]))
  })

  test('at the counter it is still the customer’s word, with where it came from beside it', () => {
    expect(phoneDose({ group: 'flu', date: '2026-10-20', by: 'pharmacy' }, 0)).toMatchObject({ reported: true, from: 'phone', byPharmacy: true })
    expect(phoneDose({ group: 'covid', date: '2026-11-02', by: 'me', proof: true }, 1)).toMatchObject({ reported: true, from: 'phone', proof: true })
    // on the phone itself the photo is an id
    expect(phoneDose({ group: 'covid', date: '2026-11-02', by: 'me', proof: -1733400000000 }, 1).proof).toBe(true)
    const plain = phoneDose({ group: 'pneumo', date: '2026-11-15', by: 'me' }, 2)
    expect(plain.proof).toBeUndefined()
    expect(plain.byPharmacy).toBeUndefined()
  })

  test('the counter takes the doses in with their origin; nothing counts before the pharmacist confirms', async () => {
    const x = await unpackIntake(await packIntake({ ...base, doses: [{ group: 'covid', date: '2026-11-02', by: 'me', proof: true }, { group: 'flu', date: '2026-10-20', by: 'pharmacy' }] }))
    const s = reduce(initial(), { do: 'intake', value: { birth: '1956-06-05', residence: 'ZH', facts: {}, focus: [], doses: x!.doses!.map(phoneDose) } })
    const rows = view(s).rows.filter(r => r.dose.from === 'phone')
    expect(rows.map(r => [r.dose.label, !!r.dose.proof, !!r.dose.byPharmacy, r.dose.reported])).toEqual([
      ['Covid-19', true, false, true],
      ['Grippe', false, true, true],
    ])
  })

  test('the pharmacy’s code after the vaccination puts the dose on the profile, not twice', () => {
    const once = merge(undefined, { doses: fromPharmacy(['flu'], '2026-12-05', []) }, '2026-12-05')
    const again = merge(once, { doses: fromPharmacy(['flu'], '2026-12-05', []) }, '2026-12-05')
    expect(again.doses).toEqual([{ group: 'flu', date: '2026-12-05', by: 'pharmacy' }])
  })
})
