import { createContext, useContext } from 'react'
import { say, ui, cantonName, type UiKey } from '../i18n/index.ts'
import type { Canton, Dose, ExtraId, GroupId, Lang, Msg } from '../engine/index.ts'
import { dateText } from '../engine/index.ts'
import { fmt } from '../engine/dates.ts'

export const LangContext = createContext<Lang>('de')
export type T = (key: UiKey, p?: Record<string, string | number>) => string
export interface Text { lang: Lang; t: T; say: (m: Msg) => string; canton: (c: Canton) => string; group: (g: GroupId | ExtraId) => string; short: (g: GroupId | ExtraId) => string; num: (n: number, digits?: number) => string; /** "a: b", in French "a : b" */ pair: (a: string, b: string) => string }

export function textFor(lang: Lang): Text {
  const t: T = (k, p) => ui(lang, k, p)
  const group = (g: GroupId | ExtraId) => t(`group.${g}`)
  return { lang, t, say: m => say(lang, m), canton: c => cantonName(lang, c), group, short: g => (g === 'dtp' ? t('short.dtp') : group(g)), num: (n, digits = 1) => n.toLocaleString(`${lang}-CH`, { minimumFractionDigits: digits, maximumFractionDigits: digits }), pair: (a, b) => `${a}${lang === 'fr' ? '\u00a0' : ''}: ${b}` }
}
export const useText = () => textFor(useContext(LangContext))
export const Colon = () => <>{useContext(LangContext) === 'fr' ? '\u00a0:' : ':'}</>

/** How a dose's date is written down, including what is not known about it. */
export function doseDate(d: Pick<Dose, 'dates' | 'precision'>, t: T): string {
  if (!d.dates.length) return t('entry.unreadable')
  if (d.precision === 'range') return t('entry.between', { a: fmt(d.dates[1] ?? d.dates[0]), b: fmt(d.dates[2] ?? d.dates[0]) })
  return dateText({ date: d.dates[0], precision: d.precision }) as string
}
