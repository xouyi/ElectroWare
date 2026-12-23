import { expect, test } from 'bun:test'
import { catalog } from './catalog'
import type { Rotation } from './project'
import { layoutLabels, overlaps, pinLayout, slotBoxes } from '../app/utils/pinLabels'

const clash = (boxes: { box: Parameters<typeof overlaps>[0] }[]) =>
  boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => overlaps(a.box, b.box)).map(() => i))

test('a tight bottom row turns its labels to read along the wire and keeps them apart', () => {
  // Pigeon 2: six pins 0.55 cell (8.8 px) apart on the bottom edge, labels going up into the body.
  const pins = ['Vdd', 'GND', 'CANH', 'CANL', 'CANH', 'CANL'].map((text, i) => ({ x: 25 + i * 8.8, y: 90, side: 'above' as const, gap: 5, text }))
  const out = layoutLabels(pins)
  expect(out.every(p => p.vertical)).toBe(true)
  expect(clash(out)).toEqual([])
  expect(out.every(p => p.box.b <= 85)).toBe(true)
})

test('a column a little tighter than the text spreads its labels apart, centred on the pins', () => {
  const out = layoutLabels([0, 6, 12].map(y => ({ x: 0, y, side: 'right' as const, gap: 3, text: 'DIO' })))
  expect(clash(out)).toEqual([])
  expect(out.map(p => p.cx)).toEqual([out[0]!.cx, out[0]!.cx, out[0]!.cx])
  expect(out[1]!.cy).toBeCloseTo(6)
  expect(Math.max(...out.map((p, i) => Math.abs(p.cy - i * 6)))).toBeLessThanOrEqual(3)
})

test('a column far tighter than the text staggers alternate labels', () => {
  const out = layoutLabels([0, 3, 6, 9].map(y => ({ x: 0, y, side: 'right' as const, gap: 3, text: 'DIO' })))
  expect(clash(out)).toEqual([])
  expect(out.map(p => p.cy)).toEqual([0, 3, 6, 9])
  expect(out[1]!.cx).toBeGreaterThan(out[0]!.cx)
})

test('no two port labels of any catalog device overlap, at any rotation', () => {
  for (const def of Object.values(catalog)) {
    for (const r of [0, 90, 180, 270] as Rotation[]) {
      const pins = pinLayout(def, r, 16)
      expect({ device: def.id, r, clash: clash(pins.filter(x => !x.port.quietLabel).map(x => x.label)) }).toEqual({ device: def.id, r, clash: [] })
    }
  }
})

test('a fuse slot sits on its seat in the picture and turns with the body', () => {
  const pdh = catalog.pdh!
  const seat = pdh.slots![9]! // channel 9, top right
  const at = (r: Rotation) => slotBoxes(pdh, r, 16)[9]!
  expect(at(0)).toMatchObject({ x: seat.x * 16, y: seat.y * 16, w: 22, h: 12 })
  expect(at(90)).toMatchObject({ x: (pdh.height - seat.y) * 16, y: seat.x * 16, w: 12, h: 22 })
  expect(at(180)).toMatchObject({ x: (pdh.width - seat.x) * 16, y: (pdh.height - seat.y) * 16 })
  expect(at(270)).toMatchObject({ x: seat.y * 16, y: (pdh.width - seat.x) * 16 })
})
