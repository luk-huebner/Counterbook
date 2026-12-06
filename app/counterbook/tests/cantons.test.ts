import { expect, test } from 'vitest'
import { CANTON, CONDITIONS, CANTONS, GROUPS, type Canton, type GroupId } from '../src/engine/index.ts'

/** Every cell of the canton table that is not a plain "allowed", typed in separately from the spreadsheet. */
const NOT: Partial<Record<Canton, Partial<Record<GroupId, 'no' | 'followup'>>>> = {
  AG: { pneumo: 'no', mening: 'no', rsv: 'no' }, AI: { rsv: 'no' }, AR: { rsv: 'no' }, OW: { rsv: 'no' }, SH: { rsv: 'no' }, TG: { rsv: 'no' }, UR: { rsv: 'no' }, ZG: { rsv: 'no' },
  FR: { zoster: 'no', pneumo: 'no', mening: 'no', rsv: 'no' },
  GL: { zoster: 'no', dtp: 'no', pneumo: 'no', mening: 'no', rsv: 'no' },
  GR: { dtp: 'followup', pneumo: 'followup', mening: 'followup', rsv: 'no' },
  JU: { mening: 'no', rsv: 'no' }, NE: { pneumo: 'no', mening: 'no', rsv: 'no' },
  SG: { zoster: 'no', pneumo: 'no', mening: 'no', rsv: 'no' },
  VD: { zoster: 'followup', dtp: 'followup', pneumo: 'no', mening: 'no', rsv: 'no' },
}
test('all 208 permissions match', () => {
  expect(Object.keys(CANTON).sort()).toEqual([...CANTONS].sort())
  for (const c of CANTONS) for (const g of GROUPS) expect(`${c} ${g} ${CANTON[c].rules[g].allowed}`).toBe(`${c} ${g} ${NOT[c]?.[g] ?? 'yes'}`)
})
test('only Neuchâtel sets a higher minimum age', () => {
  expect(CANTONS.flatMap(c => GROUPS.filter(g => (CANTON[c].rules[g].minAge ?? 16) > 16).map(g => `${c} ${g} ${CANTON[c].rules[g].minAge}`))).toEqual(['NE zoster 65'])
})
test('every canton has explicit conditions and a source', () => {
  for (const c of CANTONS) { expect(CONDITIONS[c]).toBeDefined(); expect(CANTON[c].url || CANTON[c].source).toBeTruthy() }
})
