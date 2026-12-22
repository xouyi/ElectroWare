import { expect, test } from 'bun:test'
import { formatLength } from './units'

test('metric shows millimetres with a decimal comma', () => {
  expect(formatLength(12, 'metric')).toBe('12 mm')
  expect(formatLength(9.5, 'metric')).toBe('9,5 mm')
})

test('inch prefers the source figure, else converts and rounds to two decimals', () => {
  expect(formatLength(12, 'inch')).toBe('0,47 in')
  expect(formatLength(11, 'inch')).toBe('0,43 in')
  expect(formatLength(12, 'inch', 0.5)).toBe('0,5 in')
  expect(formatLength(9.5, 'inch', 0.375)).toBe('0,375 in')
})
