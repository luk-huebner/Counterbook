import type { Canton, Lang } from '../engine/types.ts'
import { LANGS } from '../engine/types.ts'

/** [German, French, English] */
const NAMES: Record<Canton, [string, string, string]> = {
  AG: ['Aargau', 'Argovie', 'Aargau'], AI: ['Appenzell Innerrhoden', 'Appenzell Rhodes-Intérieures', 'Appenzell Innerrhoden'], AR: ['Appenzell Ausserrhoden', 'Appenzell Rhodes-Extérieures', 'Appenzell Ausserrhoden'],
  BE: ['Bern', 'Berne', 'Bern'], BL: ['Basel-Landschaft', 'Bâle-Campagne', 'Basel-Landschaft'], BS: ['Basel-Stadt', 'Bâle-Ville', 'Basel-Stadt'], FR: ['Freiburg', 'Fribourg', 'Fribourg'], GE: ['Genf', 'Genève', 'Geneva'],
  GL: ['Glarus', 'Glaris', 'Glarus'], GR: ['Graubünden', 'Grisons', 'Graubünden'], JU: ['Jura', 'Jura', 'Jura'], LU: ['Luzern', 'Lucerne', 'Lucerne'], NE: ['Neuenburg', 'Neuchâtel', 'Neuchâtel'], NW: ['Nidwalden', 'Nidwald', 'Nidwalden'],
  OW: ['Obwalden', 'Obwald', 'Obwalden'], SG: ['St. Gallen', 'Saint-Gall', 'St. Gallen'], SH: ['Schaffhausen', 'Schaffhouse', 'Schaffhausen'], SO: ['Solothurn', 'Soleure', 'Solothurn'], SZ: ['Schwyz', 'Schwyz', 'Schwyz'],
  TG: ['Thurgau', 'Thurgovie', 'Thurgau'], TI: ['Tessin', 'Tessin', 'Ticino'], UR: ['Uri', 'Uri', 'Uri'], VD: ['Waadt', 'Vaud', 'Vaud'], VS: ['Wallis', 'Valais', 'Valais'], ZG: ['Zug', 'Zoug', 'Zug'], ZH: ['Zürich', 'Zurich', 'Zurich'],
}
export const cantonName = (lang: Lang, c: Canton) => NAMES[c][LANGS.indexOf(lang)]
export const CANTON_NAMES = NAMES
