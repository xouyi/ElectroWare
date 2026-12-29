import { expect, test } from 'bun:test'
import { swerveRobot } from './engine/fixtures'
import { parseProject } from './project'
import { layoutMetrics, layoutOrder, routeAll } from './routeAll'
import type { End } from './routeAll'
import { readFileSync } from 'node:fs'

const end = (x: number, y: number, dx: number, dy: number): End => ({ p: { x, y }, dir: { x: dx, y: dy }, box: { x: 0, y: 0, w: 1, h: 1 }, pins: [] })

test('a row of pins is laid out in the order that nests: far-side wires last pin first, near-side first pin first', () => {
  // Pins on the left edge of one part at y = 0, 10, 20, 30; the first two head up, the last two head down.
  const w = [0, 10, 20, 30].map((y, i) => ({ id: i, y, ty: i < 2 ? -50 : 90 }))
  const order = layoutOrder(w, v => [end(0, v.y, -1, 0), end(-100, v.ty, 1, 0)], () => 'pdh').map(v => v.id)
  // Up-going ones from the first pin down, down-going ones from the last pin up; rows stay together.
  expect(order.filter(i => i < 2)).toEqual([0, 1])
  expect(order.filter(i => i >= 2)).toEqual([3, 2])
})

test('rows of different parts or edges keep their own order', () => {
  const rows = [{ id: 'a', part: 'p', dx: -1 }, { id: 'b', part: 'q', dx: -1 }, { id: 'c', part: 'p', dx: 1 }]
  const order = layoutOrder(rows, r => [end(0, 0, r.dx, 0), end(50, 50, 1, 0)], r => r.part).map(r => r.id)
  expect(order).toEqual(['a', 'b', 'c'])
})

test('automatic layout: no wire through a part, overlaps do not regress, and it stays fast', () => {
  // The swerve went from 10 to 14 with the Systemcore, whose CAN and Smart I/O pins are stacked and share their way out.
  // rehber-2 went from 13 to 15 when the roboRIO gained its I2C and PWM pins, which the router steers around.
  const rehber = parseProject(JSON.parse(readFileSync(new URL('../examples/tr/swerve-cift-modul-vrm.json', import.meta.url), 'utf8')))
  for (const [name, p, maxOverlaps, maxMs] of [['swerve', swerveRobot(), 14, 400], ['rehber-2', rehber, 15, 1500]] as const) {
    const t0 = performance.now()
    const routes = routeAll(p)
    const ms = performance.now() - t0
    const m = layoutMetrics(p, routes)
    expect({ name, through: m.throughParts }).toEqual({ name, through: 0 })
    expect(m.overlaps).toBeLessThanOrEqual(maxOverlaps)
    expect(ms).toBeLessThan(maxMs)
    expect(routes.size).toBe(p.wires.length)
  }
})
