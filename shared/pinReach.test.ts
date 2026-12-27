import { describe, expect, test } from 'bun:test'
import { pinReach, pinsInReach } from './pinReach'

const pins = [{ x: 0, y: 0, id: 'a' }, { x: 16, y: 0, id: 'b' }, { x: 100, y: 0, id: 'c' }]
const ids = (l: { id: string }[]) => l.map(p => p.id)

describe('pinsInReach', () => {
  test('mouse reach is 12 screen px, touch 22', () => {
    expect(pinReach(false)).toBe(12)
    expect(pinReach(true)).toBe(22)
    expect(ids(pinsInReach(pins, { x: -12, y: 0 }, 1, false))).toEqual(['a'])
    expect(ids(pinsInReach(pins, { x: -13, y: 0 }, 1, false))).toEqual([])
    expect(ids(pinsInReach(pins, { x: -22, y: 0 }, 1, true))).toEqual(['a'])
  })
  test('the reach is in screen px: zoomed out it covers more of the canvas', () => {
    expect(ids(pinsInReach(pins, { x: -40, y: 0 }, 0.5, true))).toEqual(['a'])
  })
  test('nearest first', () => {
    expect(ids(pinsInReach(pins, { x: 10, y: 0 }, 1, true))).toEqual(['b', 'a'])
  })
  test('a finger nearer the part middle than any pin means the part', () => {
    expect(ids(pinsInReach(pins, { x: 8, y: 18 }, 0.5, true, { x: 8, y: 20 }))).toEqual([])
    expect(ids(pinsInReach(pins, { x: 1, y: 1 }, 0.5, true, { x: 8, y: 20 }))).toEqual(['a', 'b'])
    // A mouse is not affected.
    expect(ids(pinsInReach(pins, { x: 0, y: 8 }, 1, false, { x: 0, y: 9 }))).toEqual(['a'])
  })
})
