import { expect, test } from 'bun:test'
import { moveZone } from './group'
import { addNote, addZone, emptyProject } from './project'
import type { Project, Wire } from './project'
import { carried, dragOffset, moveHits } from './reroute'
import type { BoxOf } from './reroute'

const wire = (id: string, from: string, to: string, waypoints: [number, number][] = []): Wire => ({ id, from: [from, 'a'], to: [to, 'a'], awg: 12, color: 'red', waypoints })
// a and b sit in the zone, c and d far outside it.
const base = (): Project => addNote(addZone({
  ...emptyProject(),
  nodes: [['a', 0], ['b', 10], ['c', 60], ['d', 80]].map(([id, x]) => ({ id: id as string, device: 'neo', x: x as number, y: 0, rotation: 0 as const })),
  wires: [wire('in', 'a', 'b'), wire('cornered', 'a', 'b', [[5, 20]]), wire('out', 'b', 'c'), wire('far', 'c', 'd', [[70, 9]])],
}, { name: 'z', x: -2, y: -2, w: 30, h: 16 }), { text: 'n', x: 1, y: 1, w: 4, h: 2 })
const boxes = (p: Project): BoxOf[] => p.nodes.map(n => ({ id: n.id, x: n.x * 16, y: n.y * 16, w: 64, h: 64 }))

test('moving a zone moves its parts, notes and inner corners; the router redraws only the wires to outside', () => {
  const p = base(), q = moveZone(p, 'z1', 3, 1)
  expect(q.nodes.map(n => [n.x, n.y])).toEqual([[3, 1], [13, 1], [60, 0], [80, 0]])
  expect(q.notes![0]).toMatchObject({ x: 4, y: 2 })
  expect(q.zones![0]).toMatchObject({ x: 1, y: -1 })
  expect(q.wires[1]!.waypoints).toEqual([[8, 21]])
  expect([q.wires[0], q.wires[2], q.wires[3]].every((w, i) => w === p.wires[[0, 2, 3][i]!])).toBe(true)
  expect([...moveHits(p.wires, q.wires, boxes(p), boxes(q), new Map(), 16)!]).toEqual(['out'])
  expect([...moveHits(q.wires, p.wires, boxes(q), boxes(p), new Map(), 16)!]).toEqual(['out']) // undo
})

test('a zone move that carries no corners keeps the same wire list', () => {
  const p = { ...base(), wires: [wire('in', 'a', 'b')] }
  expect(moveZone(p, 'z1', 1, 0).wires).toBe(p.wires)
})

test('a wire in the way of a moved part, or an inner wire now running through an outside part, is redrawn', () => {
  const p = base(), q = moveZone(p, 'z1', 3, 0)
  const through = (b: BoxOf) => [{ x: b.x - 16, y: b.y + 8 }, { x: b.x + b.w + 16, y: b.y + 8 }]
  const routes = new Map([['in', through(boxes(q)[3]!)], ['far', through(boxes(q)[0]!)]])
  expect([...moveHits(p.wires, q.wires, boxes(p), boxes(q), routes, 16)!].sort()).toEqual(['in', 'out'])
  // "far" has hand corners: it stays as drawn.
})

test('anything other than a move asks for a full layout', () => {
  const p = base(), at = boxes(p)
  expect(moveHits(p.wires, p.wires.map(w => (w.id === 'far' ? { ...w, waypoints: [] } : w)), at, at, new Map(), 16)).toBeNull()
  expect(moveHits(p.wires, p.wires.slice(1), at, at, new Map(), 16)).toBeNull()
  expect(moveHits(p.wires, p.wires, at.slice(1), at, new Map(), 16)).toBeNull()
})

test('a route follows rigidly only when both of its pins moved by the same step', () => {
  const r = [{ x: 0, y: 0 }, { x: 0, y: 8 }, { x: 32, y: 8 }]
  expect(carried(r, { x: 16, y: -16 }, { x: 48, y: -8 })).toEqual([{ x: 16, y: -16 }, { x: 16, y: -8 }, { x: 48, y: -8 }])
  expect(carried(r, { x: 16, y: 0 }, { x: 32, y: 8 })).toBeUndefined()
  expect(carried(r, { x: 0, y: 0 }, { x: 32, y: 8 })).toBe(r)
})

test('hand corners follow a drag only when both end parts are dragged together', () => {
  const home = { x: 0, y: 0, w: 1, h: 1 }, moved = { ...home, x: 32, y: 16 }
  expect(dragOffset(moved, home, moved, home)).toEqual({ x: 32, y: 16 })
  expect(dragOffset(moved, home, home, home)).toEqual({ x: 0, y: 0 })
})
