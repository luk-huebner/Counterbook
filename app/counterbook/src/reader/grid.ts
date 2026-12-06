/**
 * The official BAG/OFSP form ("Pro Impfstoff eine Zeile, alle Komponenten mit X markieren") has slanted tick columns
 * between the date and the stamp. The table finder of the reader program cuts its columns wrongly, so on these pages
 * the rows are rebuilt here from the lines of text: one date line is one dose, the vaccine is what stands to its left.
 * Rows rebuilt this way come from a single reading, so nothing on them is taken as certain unless the recogniser was sure.
 */
import type { Box, Look, RawPage, RawRow } from './parse.ts'

type Line = RawPage['lines'][number]
const HEAD = /pro impfstoff eine zeile|komponenten mit x|une ligne par vaccin|composants d.un x|una riga per vaccino|componenti con una x/i
const END = /wichtige angaben|indications importantes|indicazioni importanti|impfausweis\s*\/|certificat de vaccination\s*\/|certificato di vaccinazione\s*\//i
const COLUMN = /^(impfstoff|handelsname|hersteller|lot.?nr|vaccin|nom commercial|fabricant|n.? de lot|vaccino|nome commerciale|fabbricante|datum|date|data|stempel|timbre|timbro)\b/i
/** A date at the start of a text, or after a vaccine name on the same line: 4.4.96, 02. JUNI 1996, 12. MRZ. 2024, 7.Mai76 */
const DATE = /(?:^|\s)(\d\s?\d?\s?[.,/-]\s?(?:\d{1,2}\s?[.,/-]?\s?\d{2,4}|[a-zäéû]{3,9}\.?\s?\d{2,4}))/i

/** Tick marks run into the date ("14.6.01 X x xx", "02. JUNI 19962X XX"); a split day ("0 3. FEB.") is joined. */
export function gridDate(s: string): string {
  let t = s.trim()
  for (let i = 0; i < 4; i++) t = t.replace(/(?:[\s·]*[xX×хХyYγ*✗✕]{1,6})+\s*$/u, '').trim()
  t = t.replace(/^(\d)\s(\d)(?=\s?[.,])/, '$1$2')
  // a month written out ends in a year of four digits; a fifth digit is a tick read as a number
  if (/[a-z]{3}/i.test(t)) t = t.replace(/((?:19|20)\d\d)\d+$/, '$1')
  return t
}

const centre = (l: { y: number; h: number }) => l.y + l.h / 2
const box = (ls: Line[]): Box => { if (!ls.length) return { x: 0, y: 0, w: 0, h: 0 }; const x = Math.min(...ls.map(l => l.x)), y = Math.min(...ls.map(l => l.y)); return { x, y, w: Math.max(...ls.map(l => l.x + l.w)) - x, h: Math.max(...ls.map(l => l.y + l.h)) - y } }

/** The rows of a BAG form page, or undefined if the page is not one. */
export function gridTable(page: RawPage): RawPage['tables'][number] | undefined {
  const lines = page.lines ?? []
  const head = lines.find(l => HEAD.test(l.s))
  if (!head) return
  const end = Math.min(...lines.filter(l => l.y > head.y + 40 && END.test(l.s)).map(l => l.y), page.height)
  // the column headings end where the handwriting starts (a label inside the table may also say "Lot-Nr.")
  const headings = lines.filter(l => l.y > head.y && l.y < end && COLUMN.test(l.s.trim()))
  const first = Math.min(...headings.map(l => l.y))
  const top = headings.length ? Math.max(...headings.filter(l => l.y < first + 90).map(l => l.y + l.h)) - 4 : head.y + 60
  const body = lines.filter(l => l.y >= top && l.y + l.h / 2 < end)

  // dates: a line that starts with one, or a vaccine name followed by one
  const found: { line: Line; text: string; at: number; name?: Line }[] = []
  for (const l of body) {
    const m = l.s.match(DATE)
    if (!m || m.index === undefined) continue
    const before = l.s.slice(0, m.index).trim().replace(/(?:\s+[oO0])+$/, '')
    const text = gridDate(l.s.slice(m.index))
    if ((text.match(/\d/g) ?? []).length < 2) continue
    if (/^(lot|ch|charge|[ei]xp|verw)\b/i.test(before) || /\b(lot|ch|[ei]xp)[.:]?\s*$/i.test(before)) continue
    found.push({ line: l, text, at: l.x + (l.w * m.index) / Math.max(1, l.s.length), ...(/[a-zäöü]{3}/i.test(before) ? { name: { ...l, s: before, w: (l.w * m.index) / l.s.length } } : {}) })
  }
  if (!found.length) return
  // the date column: where most dates start. Stamps on the right and labels on the left carry dates too.
  const xs = found.map(d => d.at).sort((a, b) => a - b)
  const col = xs[Math.floor(xs.length / 2)], near = (x: number) => Math.abs(x - col) < Math.max(45, page.width * 0.05)
  const inCol = found.filter(d => near(d.at))
  // handwriting read badly ("2103/6", "O5.11.24", "16.05/5") is still a date if it stands in the date column
  for (const l of body) if (!found.some(d => d.line === l) && near(l.x) && /^[\dOoIlL][\dOoIlLsS\s.,/\-]{3,11}$/.test(gridDate(l.s)) && (l.s.match(/\d/g) ?? []).length >= 3) inCol.push({ line: l, text: gridDate(l.s), at: l.x })
  inCol.sort((a, b) => a.line.y - b.line.y)
  if (!inCol.length) return
  const gaps = inCol.slice(1).map((d, i) => centre(d.line) - centre(inCol[i].line)).filter(g => g > 12).sort((a, b) => a - b)
  const pitch = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 50

  // vaccine names: left of the date column, inside the table
  const names = body.filter(l => l.x + l.w * 0.5 < col - 5 && !inCol.some(d => d.line === l) && /[a-zäöü]{2}/i.test(l.s))
  const owner = new Map<Line, number>()
  for (const n of names) {
    let best = -1, far = Infinity
    inCol.forEach((d, i) => { const g = Math.abs(centre(n) - centre(d.line)); if (g < far) { far = g; best = i } })
    if (best >= 0 && far < pitch * 0.6) owner.set(n, best)
  }
  const rows: RawRow[] = []
  inCol.forEach((d, i) => {
    let mine = [...(d.name ? [d.name] : []), ...names.filter(n => owner.get(n) === i)]
    // two dates written in one cell share its vaccine
    if (!mine.some(n => /[a-zäöü]{3}/i.test(n.s.replace(/\b(lot|ch|charge)\b[.:]?/gi, ''))) && i > 0 && centre(d.line) - centre(inCol[i - 1].line) < pitch * 0.8) mine = [...(inCol[i - 1].name ? [inCol[i - 1].name!] : []), ...names.filter(n => owner.get(n) === i - 1)]
    mine.sort((a, b) => a.y - b.y)
    const date: Look[] = [{ s: d.text, c: d.line.c }]
    const vaccine: Look[] = mine.length ? [{ s: mine.map(n => n.s).join(' ¦ '), c: Math.min(...mine.map(n => n.c)) }] : []
    rows.push({ date, vaccine, notes: [], sharp: 1, dateBox: box([d.line]), vaccineBox: box(mine), rowBox: box([d.line, ...mine]) })
  })
  return { title: 'Impfungen', grid: true, pitch, x: col, y: top, rows }
}
