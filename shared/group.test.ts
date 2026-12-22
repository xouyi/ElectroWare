import { describe, expect, test } from 'bun:test'
import { alignGroup, zoneAround, copyGroup, distributeGroup, moveGroup, parseClip, pasteClip, removeGroup } from './group'
import { addWire, emptyProject, nodeBox, parseProject } from './project'
import type { Project } from './project'
import { swerveRobot } from './engine/fixtures'

/** One swerve module: two Krakens and a CANcoder on one CAN line, plus a part and a note outside it. */
function module(): Project {
  let p: Project = {
    ...emptyProject(),
    nodes: [
      { id: 'k1', device: 'kraken_x60', x: 0, y: 0, rotation: 0, label: 'Kraken 1', canId: 1 },
      { id: 'k2', device: 'kraken_x60', x: 12, y: 0, rotation: 0, label: 'Ön Sol Sürüş', canId: 2 },
      { id: 'cc', device: 'cancoder', x: 24, y: 2, rotation: 0, canId: 3 },
      { id: 'far', device: 'kraken_x60', x: 60, y: 0, rotation: 0 },
    ],
    notes: [{ id: 'n1', text: 'modül', x: 0, y: 12, w: 4, h: 2 }],
  }
  p = addWire(p, ['k1', 'can_h_2'], ['k2', 'can_h_1'], true, [[10, 8]])
  p = addWire(p, ['k2', 'can_h_2'], ['cc', 'can_h_1'], true)
  p = addWire(p, ['far', 'can_h_1'], ['k1', 'can_h_1'], true)
  return p
}

describe('moveGroup', () => {
  test('moves parts and notes together; internal wires keep their shape, outside wires keep their corners', () => {
    const p = module()
    const q = moveGroup(p, ['k1', 'k2', 'cc'], ['n1'], 3, -2)
    expect(q.nodes.find(n => n.id === 'k1')).toMatchObject({ x: 3, y: -2 })
    expect(q.nodes.find(n => n.id === 'far')).toMatchObject({ x: 60, y: 0 })
    expect(q.notes![0]).toMatchObject({ x: 3, y: 10 })
    expect(q.wires[0]!.waypoints).toEqual([[13, 6]])
    expect(q.wires.find(w => w.from[0] === 'far')!.waypoints).toEqual(p.wires.find(w => w.from[0] === 'far')!.waypoints)
  })
  test('no move is the same project (no undo step)', () => {
    const p = module()
    expect(moveGroup(p, ['k1'], [], 0, 0)).toBe(p)
  })
})

test('removeGroup drops the parts, their wires and the notes', () => {
  const q = removeGroup(module(), ['k1', 'k2'], ['n1'])
  expect(q.nodes.map(n => n.id)).toEqual(['cc', 'far'])
  expect(q.wires).toEqual([])
  expect(q.notes).toEqual([])
})

describe('copy and paste', () => {
  test('copies the parts, internal wires only, and notes', () => {
    const c = copyGroup(module(), ['k1', 'k2', 'cc'], ['n1'])
    expect(c.nodes.map(n => n.id)).toEqual(['k1', 'k2', 'cc'])
    expect(c.wires).toHaveLength(4)
    expect(c.wires.every(w => w.from[0] !== 'far' && w.to[0] !== 'far')).toBe(true)
    expect(c.notes).toHaveLength(1)
  })

  test('pastes with fresh ids, cleared CAN ids, numbered labels, translated corners, into free space', () => {
    const p = module()
    const c = copyGroup(p, ['k1', 'k2', 'cc'], [])
    const r = pasteClip(p, c, { x: 0, y: 0 })
    expect(r.nodeIds).toHaveLength(3)
    const added = r.project.nodes.filter(n => r.nodeIds.includes(n.id))
    expect(added.every(n => !p.nodes.some(o => o.id === n.id))).toBe(true)
    expect(added.every(n => n.canId === undefined)).toBe(true)
    expect(added.map(n => n.label)).toEqual(['Kraken 2', 'Ön Sol Sürüş', undefined])
    // The original spot is taken, so the copy moves; every copied wire comes along with the same shape.
    const k1 = added[0]!
    expect(k1.x !== 0 || k1.y !== 0).toBe(true)
    const newWires = r.project.wires.slice(p.wires.length)
    expect(newWires).toHaveLength(4)
    expect(new Set(r.project.wires.map(w => w.id)).size).toBe(r.project.wires.length)
    expect(newWires[0]!.waypoints).toEqual([[10 + k1.x, 8 + k1.y]])
    expect(newWires.map(w => [w.awg, w.color])).toEqual(c.wires.map(w => [w.awg, w.color]))
    // Still a valid project.
    expect(() => parseProject(JSON.parse(JSON.stringify(r.project)))).not.toThrow()
  })

  test('three pastes number the labels on and never overlap', () => {
    let p = module()
    const c = copyGroup(p, ['k1', 'k2', 'cc'], [])
    for (let i = 0; i < 3; i++) p = pasteClip(p, c, { x: 0, y: 0 }).project
    expect(p.nodes.filter(n => n.label?.startsWith('Kraken')).map(n => n.label).sort()).toEqual(['Kraken 1', 'Kraken 2', 'Kraken 3', 'Kraken 4'])
    expect(p.nodes).toHaveLength(4 + 9)
  })

  test('parseClip accepts a round trip and rejects hostile input', () => {
    const c = copyGroup(module(), ['k1', 'k2', 'cc'], ['n1'])
    expect(parseClip(JSON.parse(JSON.stringify(c)))).toEqual(c)
    for (const bad of [null, 1, 'x', [], {}, { ...c, kind: 'other' }, { ...c, version: 2 }, { ...c, nodes: 'x' },
      { ...c, nodes: [{ id: 'a', device: 'nope', x: 0, y: 0, rotation: 0 }] },
      { ...c, wires: [{ ...c.wires[0], to: ['ghost', 'can_h'] }] },
      { ...c, nodes: [] }]) {
      expect(() => parseClip(bad)).toThrow()
    }
  })
})

describe('align and distribute', () => {
  const three = (): Project => ({
    ...emptyProject(),
    nodes: [
      { id: 'a', device: 'cancoder', x: 0, y: 0, rotation: 0 },
      { id: 'b', device: 'cancoder', x: 10, y: 5, rotation: 0 },
      { id: 'c', device: 'cancoder', x: 30, y: 9, rotation: 0 },
    ],
  })
  // A CANcoder is 4 x 3 cells.
  test('aligns edges and centres on the selection bounds', () => {
    const at = (p: Project) => p.nodes.map(n => [n.x, n.y])
    expect(at(alignGroup(three(), ['a', 'b', 'c'], [], 'left'))).toEqual([[0, 0], [0, 5], [0, 9]])
    expect(at(alignGroup(three(), ['a', 'b', 'c'], [], 'right'))).toEqual([[30, 0], [30, 5], [30, 9]])
    expect(at(alignGroup(three(), ['a', 'b', 'c'], [], 'hcenter'))).toEqual([[15, 0], [15, 5], [15, 9]])
    expect(at(alignGroup(three(), ['a', 'b', 'c'], [], 'top'))).toEqual([[0, 0], [10, 0], [30, 0]])
    expect(at(alignGroup(three(), ['a', 'b', 'c'], [], 'bottom'))).toEqual([[0, 9], [10, 9], [30, 9]])
    expect(at(alignGroup(three(), ['a', 'b', 'c'], [], 'vcenter'))).toEqual([[0, 5], [10, 5], [30, 5]])
  })
  test('distributes with equal gaps, ends fixed, snapped to whole cells', () => {
    expect(distributeGroup(three(), ['a', 'b', 'c'], [], 'x').nodes.map(n => n.x)).toEqual([0, 15, 30])
    expect(distributeGroup(three(), ['a', 'b', 'c'], [], 'y').nodes.map(n => n.y)).toEqual([0, 5, 9])
  })
  test('parts wired to each other move as one block, unless the whole selection is one block', () => {
    let p = module()
    const c = copyGroup(p, ['k1', 'k2', 'cc'], [])
    const r = pasteClip(p, c, { x: 0, y: 30 })
    p = r.project
    const all = ['k1', 'k2', 'cc', ...r.nodeIds]
    const top = alignGroup(p, all, [], 'left')
    const at = (q: Project, id: string) => q.nodes.find(n => n.id === id)!
    // Both modules keep their own layout and share a left edge.
    expect(at(top, r.nodeIds[0]!).x).toBe(0)
    expect(at(top, r.nodeIds[1]!).x - at(top, r.nodeIds[0]!).x).toBe(12)
    expect(at(top, 'k2').x).toBe(12)
    // One wired block alone: its parts align with each other.
    expect(at(alignGroup(module(), ['k1', 'k2', 'cc'], [], 'top'), 'cc').y).toBe(0)
  })
  test('already aligned is the same project', () => {
    const p = alignGroup(three(), ['a', 'b', 'c'], [], 'top')
    expect(alignGroup(p, ['a', 'b', 'c'], [], 'top')).toBe(p)
  })
})

test('the swerve example: copying one module keeps its internal wires', () => {
  const p = swerveRobot()
  const ids = p.nodes.filter(n => n.label?.startsWith('Ön Sol')).map(n => n.id)
  expect(ids.length).toBeGreaterThan(1)
  const c = copyGroup(p, ids, [])
  const r = pasteClip(p, c, { x: 0, y: 0 })
  expect(r.project.wires.length - p.wires.length).toBe(c.wires.length)
})

test('a zone around a selection clears the parts and notes by the padding', () => {
  const p = module()
  const ids = p.nodes.map(n => n.id)
  const z = zoneAround(p, ids, [], 2)!
  for (const n of p.nodes) {
    const b = nodeBox(n)
    expect(b.x).toBeGreaterThanOrEqual(z.x + 2)
    expect(b.y).toBeGreaterThanOrEqual(z.y + 2)
    expect(b.x + b.w).toBeLessThanOrEqual(z.x + z.w - 2)
    expect(b.y + b.h).toBeLessThanOrEqual(z.y + z.h - 2)
  }
  expect(zoneAround(p, [], [])).toBeUndefined()
})
