/**
 * The pharmacist's check before the sheet goes to the person: only what was looked at, nothing about what is due.
 * Without it the person's sheet says "preliminary".
 */
import { FACT, FACTS, applies } from '../engine/index.ts'
import { OWN, type State, type View } from './state.ts'

export const ASK_ORDER = ['immune', 'heart', 'lung', 'organs', 'life'] as const
export type AskGroup = (typeof ASK_ORDER)[number]

/**
 * The health questions as the sheet shows them: one row per group, then the single questions.
 * rest: questions of a group in which something was named, still open; "nothing else" answers them.
 */
export function questionRows(s: State, v: View) {
  const open = new Set(v.result?.questions.map(q => q.fact) ?? []), age = v.age ?? 0
  const rows = ASK_ORDER.map(group => {
    const facts = FACTS.filter(f => f.group === group && !OWN.includes(f.id) && applies(f, age, v.sex))
    const chosen = facts.filter(f => s.facts[f.id] && s.facts[f.id] !== 'no')
    const waiting = facts.filter(f => open.has(f.id))
    return {
      group, facts, chosen, waiting, isOpen: s.openGroups.includes(group), allNo: facts.length > 0 && facts.every(f => s.facts[f.id] === 'no'),
      heard: chosen.filter(f => s.heard.includes(f.id)).map(f => f.id), rest: chosen.length ? waiting.filter(f => !s.expand.includes(f.id)).map(f => f.id) : [],
    }
  })
  const own = OWN.filter(id => applies(FACT[id], age, v.sex) && (open.has(id) || s.facts[id] !== undefined))
  const asking = rows.filter(x => x.waiting.length && !x.isOpen && !x.chosen.length && !x.allNo)
  const left = asking.length + rows.filter(x => !x.isOpen && x.rest.length).length + own.filter(id => s.facts[id] === undefined).length
  return { rows, own, asking, left }
}

/** Asked before every injection, also when the profile already said something. */
export function safetyAsks(s: State, v: View): string[] {
  const zoster = v.result?.groups.find(g => g.group === 'zoster')?.due
  return ['acute', 'allergy', 'bleeding',
    ...(zoster?.status === 'booster' || zoster?.status === 'catchup' || s.facts.zosterNow ? ['zosterNow'] : []),
    'immune', ...(v.age !== undefined && applies(FACT.pregnancy, v.age, v.sex) ? ['pregnancy'] : [])]
}

/** The immune system as one answer: yes when an illness or medicine is named or being picked, no when all were denied. */
export function immuneSaid(s: State, v: View): 'yes' | 'no' | undefined {
  const facts = FACTS.filter(f => f.group === 'immune' && (v.age === undefined || applies(f, v.age, v.sex)))
  if (s.openGroups.includes('immune') || facts.some(f => s.facts[f.id] && s.facts[f.id] !== 'no')) return 'yes'
  return facts.every(f => s.facts[f.id] === 'no') ? 'no' : undefined
}

/** The questions before the injection that have no answer yet. */
export const safetyLeft = (s: State, v: View) => safetyAsks(s, v).filter(id => (id === 'immune' ? immuneSaid(s, v) : s.facts[id]) === undefined)

export interface Gate {
  /** Age and canton confirmed with the person, ticked by hand. */
  person: boolean
  /** No entry left whose reading would change the result. */
  entries: boolean
  /** No question left that the sheet asks, nothing from the profile unconfirmed. */
  health: boolean
  /** Only when something can be given: the questions before the injection. */
  safety?: boolean
}
export function gateOf(s: State, v: View, injection: boolean): Gate {
  const r = v.result
  return {
    person: s.personOk,
    entries: !!r && ![...r.groups, ...r.extras].some(g => g.doubts.length),
    health: !!r && !questionRows(s, v).left && !s.heard.length && !s.openGroups.length,
    ...(injection ? { safety: !safetyLeft(s, v).length } : {}),
  }
}
export const ready = (g: Gate) => Object.values(g).every(Boolean)

/** What the check was about. When it changes afterwards, the check no longer counts. */
export const signatureOf = (s: State, v: View): string => JSON.stringify([
  s.visit, s.person, s.facts, s.edits, v.rows.map(x => x.id),
  [...(v.result?.groups ?? []), ...(v.result?.extras ?? [])].map(g => [g.group, g.due.status, g.due.from ?? '', g.due.headline]),
])

/** The day of the check, when it still holds. */
export const checkedOn = (s: State, v: View) => (s.approved && s.approved === signatureOf(s, v) ? s.visit : undefined)
