import { ENGINE } from './engine.ts'
import { UI, type UiKey } from './ui.ts'
import { cantonName } from './cantons.ts'
import { LANGS, type Canton, type Lang, type Msg } from '../engine/types.ts'

/** {n} is a value, {n|Dosis|Dosen} the word that fits the number. */
const HOLE = /\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g
const count = (lang: Lang, v: unknown, one: string, many: string) => Number(v) === 1 || (lang === 'fr' && Number(v) === 0) ? one : many

/** Turns a message of the rule engine into text. The same message gives the same meaning in every language. */
export function say(lang: Lang, msg: Msg): string {
  const i = LANGS.indexOf(lang)
  const text = ENGINE[msg.k]?.[i] ?? `[${msg.k}]`
  return text.replace(HOLE, (_, name: string, one?: string, many?: string) => {
    const v = msg.p?.[name]
    if (one !== undefined) return count(lang, v, one, many!)
    return v === undefined ? '' : typeof v === 'object' ? say(lang, v) : name === 'canton' ? cantonName(lang, v as Canton) : String(v)
  })
}
/** Interface text. */
export function ui(lang: Lang, key: UiKey, p?: Record<string, string | number>): string {
  return UI[key][LANGS.indexOf(lang)].replace(HOLE, (_, name: string, one?: string, many?: string) => one !== undefined ? count(lang, p?.[name], one, many!) : String(p?.[name] ?? ''))
}
export { cantonName }
export type { UiKey }
