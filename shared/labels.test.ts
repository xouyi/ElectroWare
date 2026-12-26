import { expect, test } from 'bun:test'
import { referenceRobot } from './engine/fixtures'
import { wireLabels } from './labels'

test('every wire gets a label for each end, naming both pins', () => {
  const p = referenceRobot()
  const labels = wireLabels(p, 'en')
  expect(labels.length).toBe(p.wires.length * 2)
  expect(new Set(labels.map(l => l.id)).size).toBe(labels.length)
  for (let i = 0; i < labels.length; i += 2) {
    expect(labels[i]!.here).toBe(labels[i + 1]!.there)
    expect(labels[i]!.there).toBe(labels[i + 1]!.here)
  }
})

test('a label carries the protecting channel and the CAN ID of the part it is on', () => {
  const p = referenceRobot()
  const withId = p.nodes.find(n => n.canId !== undefined)!
  const labels = wireLabels(p, 'en')
  expect(labels.some(l => l.note.includes(`CAN ID ${withId.canId}`))).toBe(true)
  expect(labels.some(l => /CH\d+ · \d+ A/.test(l.note))).toBe(true)
  // The PDH has a CAN ID of its own; its battery wires do not carry it.
  expect(labels.find(l => l.here.includes('battery input'))!.note).not.toContain('CAN ID')
})
