import { expect, test } from 'vitest'
import { clock, openAt, parseHours } from '../src/ui/hours.ts'

const open = (text: string, day: number, time: string) => {
  const [h, m] = time.split(':').map(Number) // 7 December 2026 is a Monday
  const week = parseHours(text)
  if (!week) return 'unknown'
  const o = openAt(week, new Date(2026, 11, 6 + day, h, m))
  return `${o.open ? 'open until' : 'closed until'} ${o.at === undefined ? '?' : clock(o.at)}${o.in ? ` +${o.in}` : ''}`
}
const usual = 'Mo-Fr 08:00-12:00,13:30-18:30; Sa 08:00-16:00'
test('ordinary week', () => {
  expect(open(usual, 1, '09:15')).toBe('open until 12:00')
  expect(open(usual, 1, '12:30')).toBe('closed until 13:30')
  expect(open(usual, 5, '18:30')).toBe('closed until 08:00 +1')
  expect(open(usual, 6, '17:00')).toBe('closed until 08:00 +2')
  expect(open(usual, 7, '10:00')).toBe('closed until 08:00 +1')
})
test('exceptions and unusual ways of writing', () => {
  expect(open('24/7', 7, '03:00')).toBe('open until 00:00')
  expect(open('Mo-Su 07:00-21:00; PH off', 7, '20:59')).toBe('open until 21:00')
  expect(open('Mo-Fr 08:00-18:30; We off', 3, '10:00')).toBe('closed until 08:00 +1')
  expect(open('Sa 08:30-12:00; Sa 14:00-17:00', 6, '15:00')).toBe('open until 17:00')
  expect(open('Mo-Fr 08:00-19:00; Th 08:00-21:00', 4, '20:00')).toBe('open until 21:00')
})
test('what is not understood is never guessed', () => {
  for (const s of ['by appointment', 'Mo-Fr 08:00-18:00; Dec 24 08:00-12:00', 'sunrise-sunset', '']) expect(parseHours(s)).toBeUndefined()
})
