import { expect, test } from 'bun:test'
import { catalog } from './catalog'
import { referenceRobot } from './engine/fixtures'
import { registry } from './registry'

test('every part has a row listing each of its wires once', () => {
  const p = referenceRobot()
  const rows = registry(p, 'en')
  expect(rows.map(r => r.id)).toEqual(p.nodes.filter(n => catalog[n.device]!.role !== 'junction' && catalog[n.device]!.role !== 'terminator').map(n => n.id))
  for (const r of rows) expect(r.links.length).toBe(p.wires.filter(w => w.from[0] === r.id || w.to[0] === r.id).length)
})

test('a load names the channel and fuse that feed it', () => {
  const rows = registry(referenceRobot(), 'en')
  expect(rows.some(r => /CH\d+ · \d+ A$/.test(r.power))).toBe(true)
  expect(rows.find(r => r.type === 'PDH')!.power).toBe('')
})
