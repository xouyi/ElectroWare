import { expect, test } from 'bun:test'
import { ringSize } from './pinRing'

test('keeps a minimum screen size when zoomed out and pins are far apart', () => {
  expect(ringSize(14, 100, 0.5)).toBe(36) // 18 screen px
})
test('hugs the pin when zoomed in: a fixed screen margin, not a flow one', () => {
  expect(ringSize(14, 100, 4)).toBe(15.5) // pin + 6 screen px
})
test('never reaches into the neighbouring pin', () => {
  for (const zoom of [0.5, 1, 2, 4]) {
    const size = ringSize(4, 6.4, zoom)
    // half the ring <= distance to the neighbour's near edge
    expect(size / 2).toBeLessThanOrEqual(6.4 - 4 / 2 + 1e-9)
    expect(size).toBeGreaterThan(4)
  }
})
test('stays outside its own pin even when neighbours leave no room', () => {
  expect(ringSize(4, 4, 1)).toBe(6)
})
