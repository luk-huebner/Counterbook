import { expect, test } from 'vitest'
import { ENGINE } from '../src/i18n/engine.ts'
import { UI } from '../src/i18n/ui.ts'
import { PASSAGES, DOCS } from '../src/data/passages.ts'
import { FACTS } from '../src/engine/index.ts'

const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
test('every sentence has the same placeholders in all languages', () => {
  for (const [k, [de, fr, en]] of Object.entries(ENGINE)) { expect(`${k} ${holes(fr)}`).toBe(`${k} ${holes(de)}`); expect(`${k} ${holes(en)}`).toBe(`${k} ${holes(de)}`); expect(de && fr && en).toBeTruthy() }
})
test('every interface text has the same placeholders in all languages', () => {
  for (const [k, [de, fr, en]] of Object.entries(UI)) { expect(`${k} ${holes(fr)}`).toBe(`${k} ${holes(de)}`); expect(`${k} ${holes(en)}`).toBe(`${k} ${holes(de)}`); expect(`${k} ${!!(de && fr && en)}`).toBe(`${k} true`) }
})
test('Swiss spelling: no ß', () => { for (const [k, t] of Object.entries({ ...ENGINE, ...UI })) expect(`${k} ${t[0].includes('ß')}`).toBe(`${k} false`) })
test('every question and option has a label', () => {
  for (const f of FACTS) { expect(ENGINE).toHaveProperty([`fact.${f.id}`]); for (const o of f.options) expect(ENGINE).toHaveProperty([`fact.${f.id}.${o.id}`]) }
})
test('every passage names an existing document and has all translations', () => {
  for (const [id, p] of Object.entries(PASSAGES)) { expect(DOCS).toHaveProperty(p.doc); expect(`${id} ${!!(p.de && p.fr && p.en && p.page)}`).toBe(`${id} true`) }
})
test('no sentence names a brand', () => {
  const brands = /shingrix|boostrix|bexsero|menveo|fluarix|priorix|engerix|twinrix|infanrix|arexvy|abrysvo|mresvia|comirnaty|spikevax|prevenar|encepur|fsme-immun|efluelda|influvac|vaxigrip|capvaxive/i
  for (const [k, t] of Object.entries({ ...ENGINE, ...UI })) expect(`${k} ${t.some(x => brands.test(x))}`).toBe(`${k} false`)
})
