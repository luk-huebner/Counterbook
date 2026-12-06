/** Benchmark of 5 Dec 2026, booklet B11: handwritten "Fluad Tetra" read as "Fluaa Tetra" came back as the nasal live vaccine Fluenz Tetra. */
import { expect, test } from 'vitest'
import { nameOptions } from '../src/reader/parse.ts'

test('a misread Fluad Tetra is not taken for Fluenz Tetra', () => {
  const top = nameOptions(['Fluaa Tetra', 'Fluaa Tetra'], 'flu')[0]
  expect(top.name.label).not.toMatch(/fluenz/i)
  expect(top.name.antigens).toEqual(['FLU'])
})
test('Fluad Tetra and Influvac Tetra are known inactivated flu vaccines', () => {
  for (const s of ['Fluad Tetra', 'Influvac Tetra']) expect(nameOptions([s, s], 'flu')[0].name.antigens).toEqual(['FLU'])
})
