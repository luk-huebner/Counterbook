import { describe, expect, test } from 'vitest'
import { analyse, CANTONS, FACTS, type Facts, type Person } from '../src/engine/index.ts'
import type { Cite } from '../src/engine/types.ts'
import { PASSAGES } from '../src/data/passages.ts'
import { addDays, addYears } from '../src/engine/dates.ts'

/** The pitch says: every answer has its official source. This walks through many people and checks that it holds. */
const VISIT = '2026-12-05'
const AGES = [16, 25, 40, 55, 65, 75, 85]
const allNo: Facts = Object.fromEntries(FACTS.map(f => [f.id, 'no']))
const allYes: Facts = Object.fromEntries(FACTS.map(f => [f.id, f.options[0]?.id ?? 'unknown']))
const PEOPLE: [string, Facts, 'f' | 'm'][] = [['healthy woman', allNo, 'f'], ['healthy man', allNo, 'm'], ['every fact', allYes, 'f']]

describe('every answer points to its source', () => {
  test('when, who and who pays cite an official passage or the cantonal table, for every group', () => {
    const missing: string[] = []
    const check = (where: string, cites: Cite[]) => {
      if (!cites.length) missing.push(`${where}: no source`)
      for (const c of cites) {
        if ('id' in c && !(c.id in PASSAGES)) missing.push(`${where}: unknown passage ${c.id}`)
        if ('canton' in c && !CANTONS.includes(c.canton)) missing.push(`${where}: unknown canton ${c.canton}`)
      }
    }
    let answers = 0
    for (const age of AGES) for (const canton of CANTONS) for (const [name, facts, sex] of PEOPLE) for (const record of ['booklet', 'none'] as const) {
      const p: Person = { birth: addDays(addYears(VISIT, -age), -100), sex, residence: canton, pharmacy: canton, visit: VISIT, facts, doses: [], record }
      for (const g of analyse(p).groups) {
        const where = `${age}, ${canton}, ${name}, ${record}, ${g.group}`
        check(`${where}, when`, g.due.cites)
        check(`${where}, who`, g.permission.cites)
        check(`${where}, who pays`, g.payment.cites)
        answers++
      }
    }
    expect(answers).toBe(AGES.length * CANTONS.length * PEOPLE.length * 2 * 8)
    expect(missing.slice(0, 20)).toEqual([])
  })
})
