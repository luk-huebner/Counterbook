import { describe, expect, it } from 'vitest'
import { understand } from '../src/ui/ask.ts'
import { ageAt } from '../src/engine/dates.ts'

const VISIT = '2026-12-05'
const u = (s: string) => { const a = understand(s, VISIT); return { ...a, age: a.birth && ageAt(a.birth, VISIT) } }

describe('questions in the pharmacist’s own words', () => {
  it('the example of the pitch', () => {
    const a = u('Kundin, 55, Diabetes, fragt nach Grippe und Gürtelrose')
    expect(a).toMatchObject({ age: 55, approx: true, sex: 'f', mentioned: ['diabetes'], focus: ['flu', 'zoster'], rest: [] })
  })
  it('means the same in French and English', () => {
    expect(u('Cliente de 55 ans, diabète, demande pour la grippe et le zona')).toMatchObject({ age: 55, sex: 'f', mentioned: ['diabetes'], focus: ['flu', 'zoster'], rest: [] })
    expect(u('Woman, 55, diabetes, asks about flu and shingles')).toMatchObject({ age: 55, sex: 'f', mentioned: ['diabetes'], focus: ['flu', 'zoster'], rest: [] })
  })
  it('keeps home canton and pharmacy canton apart', () => {
    expect(u('Wohnt in Luzern, Apotheke in Genf, 67 Jahre, Pneumokokken')).toMatchObject({ residence: 'LU', pharmacy: 'GE', age: 67, focus: ['pneumo'] })
    expect(u('Homme de 70 ans, habite à Fribourg, pharmacie à Neuchâtel')).toMatchObject({ residence: 'FR', pharmacy: 'NE', age: 70, sex: 'm' })
    expect(u('34-jährige Frau aus dem Kanton Bern')).toMatchObject({ residence: 'BE', age: 34, sex: 'f' })
  })
  it('knows cantons by their main town', () => {
    expect(u('Schülerin, 17 Jahre, Apotheke in Basel, gesund')).toMatchObject({ pharmacy: 'BS', sex: 'f', age: 17, rest: [] })
    expect(u('wohnt in Lausanne, Apotheke in Basel-Stadt')).toMatchObject({ residence: 'VD', pharmacy: 'BS' })
    expect(u('Apotheke in Liestal')).toMatchObject({ pharmacy: 'BL' })
  })
  it('reads dates of birth, years of birth and ages', () => {
    expect(u('geb. 14.03.1971, Impfung?')).toMatchObject({ birth: '1971-03-14', age: 55 })
    expect(u('Jahrgang 1950')).toMatchObject({ birth: '1950-07-01', approx: true })
    expect(u('55')).toMatchObject({ age: 55 })
    expect(u('8-jähriger Sohn')).toMatchObject({ age: 8 })
  })
  it('understands pregnancy weeks', () => {
    expect(u('Schwanger, 28. Woche, 31 Jahre')).toMatchObject({ sex: 'f', age: 31, facts: { pregnancy: 'w13' } })
    expect(u('Enceinte, semaine 33, 30 ans')).toMatchObject({ facts: { pregnancy: 'w32' }, age: 30 })
    expect(u('pregnant, 29')).toMatchObject({ mentioned: ['pregnancy'], age: 29 })
  })
  it('recognises product names without preferring one', () => {
    expect(u('Frau 66 will Shingrix').focus).toEqual(['zoster'])
    expect(u('Boostrix Polio mit 45').focus).toEqual(['dtp'])
    expect(u('Boostrix Polio mit 45').age).toBe(45)
  })
  it('says what lies outside instead of guessing', () => {
    expect(u('Mann, 40, reist nach Thailand, Gelbfieber?').outside).toEqual(['travel'])
    expect(u('Welcher Grippeimpfstoff ist besser?')).toMatchObject({ outside: ['brand'], focus: ['flu'] })
    expect(u('Kundin, 55, Endometriose').rest).toEqual(['endometriose'])
  })
  it('does not turn a healthy person into a list of open questions', () => expect(u('Mann, 45, sonst gesund, Auffrischung Tetanus')).toMatchObject({ healthy: true, focus: ['dtp'], sex: 'm', rest: [] }))
  it('takes stages and values typed along', () => {
    expect(u('Mann, 66, COPD GOLD 3').facts).toMatchObject({ copd: 'gold34' })
    expect(u('BPCO stade 2, 70 ans').facts).toMatchObject({ copd: 'gold2' })
    expect(u('Herzinsuffizienz NYHA II, 72')).toMatchObject({ facts: { hf: 'nyha2' }, mentioned: [], age: 72 })
    expect(u('Frau, BMI 36, 55 Jahre')).toMatchObject({ facts: { bmi: '35' }, age: 55 })
    expect(u('Niereninsuffizienz, GFR 25, 68')).toMatchObject({ facts: { kidney: 's4' }, age: 68 })
    expect(u('Diabetes Typ 2, HbA1c 8,4 %, 60')).toMatchObject({ facts: { diabetes: 'high' }, mentioned: [], age: 60 })
    expect(u('Diabetes, HbA1c 7.1, 60')).toMatchObject({ facts: { diabetes: 'unknown' }, mentioned: ['diabetes'] })
  })
  it('takes medicines and autoimmune diseases as they are named in the plan', () => {
    expect(u('Kunde, 58, Methotrexat').facts).toMatchObject({ drugs: 'low' })
    expect(u('Frau 52 mit JAK-Hemmer').facts).toMatchObject({ drugs: 'jak' })
    expect(u('Morbus Crohn, 45')).toMatchObject({ facts: { autoimmune: 'yes' }, mentioned: ['drugs'] })
    expect(u('Polyarthrite rhumatoïde, 61 ans')).toMatchObject({ facts: { autoimmune: 'yes' }, mentioned: ['drugs'] })
    expect(u('Rheuma, 70')).toMatchObject({ facts: {}, unsure: ['autoimmune', 'drugs'] })
    expect(u('Chemotherapie wegen Brustkrebs, 50')).toMatchObject({ mentioned: ['cancer'] })
    expect(u('Lungenemphysem, 67')).toMatchObject({ mentioned: ['lungOther'], rest: [] })
    expect(u('pulmonale Hypertonie, 67')).toMatchObject({ mentioned: ['lungOther'], facts: {} })
  })
  it('does not count what is denied', () => {
    expect(u('Mann, 60, kein Diabetes, keine COPD').facts).toEqual({ diabetes: 'no', copd: 'no' })
    expect(u('nicht schwanger, 30 Jahre')).toMatchObject({ facts: { pregnancy: 'no' }, mentioned: [] })
    expect(u('Femme, 40 ans, pas de diabète, pas enceinte').facts).toEqual({ diabetes: 'no', pregnancy: 'no' })
    expect(u('weder Asthma noch COPD, 50').facts).toEqual({ asthma: 'no', copd: 'no' })
    expect(u('geht nie in den Wald, 50').facts).toEqual({ ticks: 'no' })
    expect(u('raucht nicht, Bluthochdruck, 50')).toMatchObject({ mentioned: ['htn'], rest: [] })
    expect(u('raucht nicht, Bluthochdruck, 50').facts.cvrisk).toBeUndefined()
    expect(u('kein Morbus Crohn, 50').facts).toEqual({})
    // a denial stops at the comma
    expect(u('noch nie geimpft, Diabetes, 60')).toMatchObject({ facts: { diabetes: 'unknown' } })
    expect(u('Asthma, nie Kortison, 40')).toMatchObject({ mentioned: ['asthma'], facts: {}, rest: [] })
  })
  it('asks instead of guessing a baby, a job or a disease', () => {
    expect(u('Grossmutter, 68, Grippe')).toMatchObject({ sex: 'f', unsure: ['baby'], facts: {}, focus: ['flu'] })
    expect(u('Neugeborenes zu Hause, Mann 34')).toMatchObject({ facts: { baby: 'yes' }, sex: 'm' })
    expect(u('war im Spital, 70').facts).toEqual({})
    expect(u('Pflegefachfrau, 30').facts).toMatchObject({ contact: 'work' })
    expect(u('Herzkrank, 75')).toMatchObject({ unsure: ['hf', 'cad', 'af'], facts: {} })
    expect(u('Leberflecken, 40').facts).toEqual({})
    expect(u('Nierensteine, 40').facts).toEqual({})
    expect(u('ohne Milz, 40').facts).toEqual({ spleen: 'missing' })
  })
})

describe('phrasings found by a test with invented questions', () => {
  it('a span of weeks is not a pregnancy', () => {
    for (const q of ['Man 66, had covid 3 weeks ago', 'Homme 66 ans, covid il y a 3 semaines']) expect(u(q)).toMatchObject({ sex: 'm', facts: {} })
  })
  it('a week counts next to a word for pregnancy or with a pregnancy unit', () => {
    expect(u('Femme 30 ans, 34 SA, coqueluche').facts.pregnancy).toBe('w32')
    expect(u('Schwanger, SSW 30').facts.pregnancy).toBe('w13')
    expect(u('Woman 30, pregnant, week 33, RSV').facts.pregnancy).toBe('w32')
  })
  it('no spleen any more', () => {
    for (const q of ['Mann 50, keine Milz mehr', 'Homme 50 ans, n’a plus de rate', 'Man 50, spleen removed']) expect(u(q).facts.spleen).toBe('missing')
  })
  it('vaccine words joined with a hyphen', () => {
    expect(u('Frau 55, Gürtelrose-Impfung').focus).toEqual(['zoster'])
    expect(u('Nierentransplantiert, 58 Jahre, Covid-Booster').focus).toEqual(['covid'])
    expect(u('Schwangere, 28. SSW, fragt nach Keuchhusten-Impfung')).toMatchObject({ focus: ['dtp'], facts: { pregnancy: 'w13' }, rest: [] })
  })
  it('healthy in French and English', () => {
    expect(u('Homme 66 ans, pas de maladie chronique, grippe')).toMatchObject({ healthy: true, rest: [] })
    expect(u('Man 66, no chronic illness, flu')).toMatchObject({ healthy: true, rest: [] })
  })
  it('two places in one canton', () => expect(u('Apotheke in Zürich, Kundin wohnt in Winterthur, 66')).toMatchObject({ pharmacy: 'ZH', residence: 'ZH', rest: [] }))
  it('the organ before "transplant" is not a second illness', () => {
    expect(u('Male, 52, kidney transplant, shingles')).toMatchObject({ mentioned: ['transplant'], facts: {} })
    expect(u('Femme 70 ans, greffe de rein').mentioned).toEqual(['transplant'])
  })
  it('tick-borne encephalitis in French and English, and "68-jähriger"', () => {
    expect(u('Homme 45 ans, rappel encéphalite à tiques')).toMatchObject({ focus: ['tbe'], rest: [] })
    expect(u('Man 45, tick-borne encephalitis booster')).toMatchObject({ focus: ['tbe'], rest: [] })
    expect(u('68-jähriger mit Asthma, fragt wegen Zeckenimpfung')).toMatchObject({ sex: 'm', focus: ['tbe'], mentioned: ['asthma'], rest: [] })
  })
})

describe('phrasings found by the simulation of 30 customers', () => {
  it('"vor 10 Jahren" is a time, not the age', () => {
    expect(u('Mann, 45, kein Impfausweis, Tetanus vor etwa 10 Jahren, möchte eine Grippeimpfung')).toMatchObject({ age: 45, sex: 'm', focus: ['flu', 'dtp'] })
    expect(u('Homme de 45 ans, tétanos il y a 10 ans')).toMatchObject({ age: 45 })
    expect(u('Man, 45, tetanus about 10 years ago')).toMatchObject({ age: 45 })
    expect(u('Frau 70, Diabetes seit 12 Jahren').age).toBe(70)
    expect(u('Tetanus alle 10 Jahre?').age).toBeUndefined()
  })
  it('a tetanus shot remembered without proof', () => {
    expect(u('Mann, 45, kein Impfausweis, Tetanus vor etwa 10 Jahren').facts).toMatchObject({ tetanusSaid: 'yes' })
    expect(u('Homme de 45 ans, tétanos il y a 10 ans').facts).toMatchObject({ tetanusSaid: 'yes' })
    expect(u('Man, 45, tetanus about 10 years ago').facts).toMatchObject({ tetanusSaid: 'yes' })
    expect(u('Frau 60, Tetanus fällig?').facts.tetanusSaid).toBeUndefined()
  })
  it('a trip named by its verb', () => {
    expect(u('fährt nach Ghana im Januar').outside).toEqual(['travel'])
    expect(u('Kundin fliegt nach Brasilien').outside).toEqual(['travel'])
    expect(u('Elle part au Sénégal en mars').outside).toEqual(['travel'])
    expect(u('Mann, 50, Grippeimpfung').outside).toEqual([])
  })
})
