/** Every quotation must appear word for word on the cited page. Needs the extracted PDF texts in local/pdftext. */
import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { PASSAGES } from '../src/data/passages.ts'
import { FACTS } from '../src/engine/index.ts'
import { lines } from '../src/engine/facts.ts'

const DIR = new URL('../local/pdftext/', import.meta.url)
const FILES: Record<string, string> = { D01: 'impfplan_2026.fixed.txt', D02: 'refdoc_2027.fixed.txt', D03: 'klv_kommentar.fixed.txt', D04: 'pharmasuisse_cantons.txt', D05: 'rsv_bulletin.txt' }
const norm = (s: string) => s.normalize('NFC').replace(/[\s\u0000-\u001f\u00ad\u00a0\u2000-\u200b\u202f\-–‐•®]/g, '').toLowerCase()

test.skipIf(!existsSync(DIR))('quotations and deciding lines are on the cited pages', () => {
  const pages: Record<string, string> = {}
  for (const [d, f] of Object.entries(FILES)) {
    const parts = readFileSync(new URL(f, DIR), 'utf8').split(/===== PAGE (\d+) of \d+ =====/)
    for (let i = 1; i < parts.length; i += 2) pages[`${d} ${+parts[i]}`] = norm(parts[i + 1])
  }
  const missing: string[] = []
  for (const [id, p] of Object.entries(PASSAGES)) if (!pages[`${p.doc} ${p.page}`]?.includes(norm(p.de))) missing.push(id)
  for (const f of FACTS) for (const o of f.options) for (const k of ['risk', 'maybe'] as const) for (const hit of Object.values(o[k] ?? {})) for (const [id, line] of lines(hit)) {
    const p = PASSAGES[id]
    if (!pages[`${p.doc} ${p.page}`]?.includes(norm(line))) missing.push(`${f.id}.${o.id} → ${id}: ${line}`)
  }
  expect(missing).toEqual([])
})
