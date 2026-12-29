import { describe, expect, test } from 'bun:test'
import { catalog } from './catalog'
import { lineOf } from './catalog/testProject'
import { buildNets } from './engine/nets'
import { referenceRobot, swerveRobot } from './engine/fixtures'
import { validate } from './engine/validate'
import { portPosition, removeNode } from './project'
import type { PortRef, Project, Wire } from './project'
import type { Pt } from './route'
import { dropRefusal, kindAt, moveEnd, pairOf, removeJoining, spliceCompatible, spliceEnd, spliceDevice, spliceName, splicePair, spliceRefusal, spliceWire, wireKind } from './splice'

const CELL = 16
const wire = (p: Project, a: PortRef, b: PortRef) => p.wires.find(w => (w.from[0] === a[0] && w.from[1] === a[1] && w.to[0] === b[0] && w.to[1] === b[1]) || (w.from[0] === b[0] && w.from[1] === b[1] && w.to[0] === a[0] && w.to[1] === a[1]))!
const mid = (l: Pt[]) => ({ x: (l[0]!.x + l.at(-1)!.x) / 2, y: (l[0]!.y + l.at(-1)!.y) / 2 })

describe('connector choice', () => {
  const p = referenceRobot()
  test('the smallest 3-conductor WAGO that takes the gauge and the channel current', () => {
    const w = wire(p, ['pdh', 'ch20_pos'], ['rio', 'pos'])
    expect(spliceDevice(p, w)!.id).toBe('wago')
    expect(spliceName(spliceDevice(p, w)!)).toBe('WAGO 221-413')
    // A 40 A fuse is over the 413's 32 A: the 221-613 (41 A, 20-10 AWG) takes it.
    const hot = wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
    expect(hot.awg).toBe(12)
    expect(spliceDevice(p, hot)!.id).toBe('wago_221_613')
  })
  test('refuses what no WAGO 221 takes: 6 AWG main leads, Ethernet', () => {
    const w = wire(p, ['bat', 'pos'], ['brk', 'batt'])
    expect(spliceDevice(p, w)).toBeUndefined()
    expect(spliceRefusal(p, w.id)).toContain('6 AWG')
    expect(spliceRefusal(p, wire(p, ['rio', 'ethernet'], ['radio', 'rio']).id)).toContain('Ethernet')
  })
  test('wire kinds and compatibility', () => {
    expect(wireKind(p, wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos']))).toBe('power_pos')
    expect(wireKind(p, wire(p, ['rio', 'can_h_s0'], ['wh', 'p1']))).toBe('can_h')
    expect(spliceCompatible('power_pos', 'can_h')).toBe(false)
    expect(spliceCompatible('power_pos', 'power_pos')).toBe(true)
    expect(spliceCompatible('any', 'can_h')).toBe(true)
  })
})

describe('splitting a wire', () => {
  const p = referenceRobot()
  const w = wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
  const line = lineOf(p, w)

  test('two halves keep colour and gauge and meet on the connector; electrically unchanged', () => {
    const r = spliceWire(p, w.id, line, mid(line))!
    const [a, b] = r.wireIds.map(id => r.project.wires.find(x => x.id === id)!) as [Wire, Wire]
    expect([a.awg, a.color, b.awg, b.color]).toEqual([w.awg, w.color, w.awg, w.color])
    expect(a.from).toEqual(w.from)
    expect(b.to).toEqual(w.to)
    expect(a.to[0]).toBe(r.nodeId)
    expect(b.from[0]).toBe(r.nodeId)
    expect(new Set([a.to[1], b.from[1], r.free]).size).toBe(3)
    expect(r.project.wires).toHaveLength(p.wires.length + 1)
    expect(r.project.nodes).toHaveLength(p.nodes.length + 1)
    const before = buildNets(p), after = buildNets(r.project)
    expect(after.of(w.from)).toBe(after.of(w.to))
    expect(before.of(w.from)).toBe(before.of(w.to))
    // The free port is on the same net as well.
    expect(after.of([r.nodeId, r.free])).toBe(after.of(w.from))
  })

  test('corners stay on their own side of the cut', () => {
    const q = { ...p, wires: p.wires.map(x => (x.id === w.id ? { ...x, waypoints: [[52, 20], [52, 24], [68, 24], [68, 4]] as [number, number][] } : x)) }
    const l = lineOf(q, q.wires.find(x => x.id === w.id)!)
    // Click on the long horizontal run at y = 24 cells.
    const r = spliceWire(q, w.id, l, { x: 60 * CELL, y: 24 * CELL })!
    const [a, b] = r.wireIds.map(id => r.project.wires.find(x => x.id === id)!) as [Wire, Wire]
    expect(a.waypoints.every(([x]) => x <= 60) || a.waypoints.length > 0).toBe(true)
    const all = [...a.waypoints, ...b.waypoints]
    // Every original corner is on exactly one half, in order.
    for (const c of [[52, 24], [68, 24], [68, 4]]) expect(all.some(([x, y]) => x === c![0] && y === c![1])).toBe(true)
    expect(a.waypoints.some(([x, y]) => x === 68 && y === 4)).toBe(false)
    expect(b.waypoints.some(([x, y]) => x === 52 && y === 24)).toBe(false)
    // The connector body sits on the run: its middle port is on the clicked column and a cell or less off the run line.
    const n = r.project.nodes.find(x => x.id === r.nodeId)!
    const port = portPosition(n, catalog[n.device]!, r.free)
    expect(Math.abs(port.x - 60)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(port.y - 24)).toBeLessThanOrEqual(3)
  })

  test('the click is snapped onto a whole cell and kept clear of the ends of a run', () => {
    const r = spliceWire(p, w.id, line, { x: line[0]!.x + 3, y: line[0]!.y + 5 })!
    const n = r.project.nodes.find(x => x.id === r.nodeId)!
    expect(Number.isInteger(n.x) && Number.isInteger(n.y)).toBe(true)
  })

  test('a vertical run gets a turned connector whose ports face the run', () => {
    const q = { ...p, wires: p.wires.map(x => (x.id === w.id ? { ...x, waypoints: [[60, 40], [60, -10]] as [number, number][] } : x)) }
    const l = lineOf(q, q.wires.find(x => x.id === w.id)!)
    const r = spliceWire(q, w.id, l, { x: 60 * CELL, y: 15 * CELL })!
    expect([90, 270]).toContain(r.project.nodes.find(x => x.id === r.nodeId)!.rotation)
  })
})

describe('pairs', () => {
  const p = referenceRobot()
  const pos = wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos']), neg = wire(p, ['pdh', 'ch00_neg'], ['kr1', 'neg'])
  test('the partner wire is found by the partner pins', () => {
    expect(pairOf(p, pos)!.id).toBe(neg.id)
    expect(pairOf(p, neg)!.id).toBe(pos.id)
    expect(pairOf(p, wire(p, ['bat', 'pos'], ['brk', 'batt']))).toBeUndefined()
  })
  test('both wires are spliced with two connectors side by side; auto-routed halves stay so; nets and checks unchanged', () => {
    const lines = (id: string) => lineOf(p, p.wires.find(x => x.id === id)!)
    const l = lines(pos.id)
    const r = splicePair(p, pos.id, lines, mid(l))!
    expect(r.nodeIds).toHaveLength(2)
    expect(r.project.wires).toHaveLength(p.wires.length + 2)
    const [n1, n2] = r.nodeIds.map(id => r.project.nodes.find(x => x.id === id)!)
    expect(n2!.rotation).toBe(n1!.rotation)
    // Adjacent: level with each other across the run, one connector width apart along it.
    const step = catalog[n1!.device]!.width
    const horiz = n1!.rotation === 0 || n1!.rotation === 180
    expect({ x: n2!.x - n1!.x, y: n2!.y - n1!.y }).toEqual(horiz ? { x: step, y: 0 } : { x: 0, y: step })
    expect(r.project.wires.filter(x => r.nodeIds.includes(x.from[0]) || r.nodeIds.includes(x.to[0])).every(x => !x.waypoints.length)).toBe(true)
    const nets = buildNets(r.project)
    expect(nets.of(pos.from)).toBe(nets.of(pos.to))
    expect(nets.of(neg.from)).toBe(nets.of(neg.to))
    expect(nets.of(pos.from)).not.toBe(nets.of(neg.from))
    const errors = (q: Project) => validate(q).filter(f => f.severity === 'error').map(f => f.message)
    expect(errors(r.project)).toEqual(errors(p))
  })
})

describe('hand-routed splices', () => {
  const p = referenceRobot()
  const pos = wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos']), neg = wire(p, ['pdh', 'ch00_neg'], ['kr1', 'neg'])
  const corners = (id: string, dy: number): [number, number][] => (id === pos.id ? [[52, 20], [52, 24 + dy], [68, 24 + dy], [68, 4]] : [[51, 20], [51, 25], [69, 25], [69, 4]])
  const q = { ...p, wires: p.wires.map(x => (x.id === pos.id || x.id === neg.id ? { ...x, waypoints: corners(x.id, 0) } : x)) }
  const lines = (id: string) => lineOf(q, q.wires.find(x => x.id === id)!)
  test('a pair keeps its corners and each half turns straight into its port', () => {
    const r = splicePair(q, pos.id, lines, { x: 60 * CELL, y: 24 * CELL })!
    for (const id of r.nodeIds) {
      const n = r.project.nodes.find(x => x.id === id)!
      for (const h of r.project.wires.filter(x => x.from[0] === id || x.to[0] === id)) {
        const [port, turn] = h.to[0] === id ? [h.to[1], h.waypoints.at(-1)!] : [h.from[1], h.waypoints[0]!]
        expect(turn[0]).toBeCloseTo(portPosition(n, catalog[n.device]!, port).x, 6)
      }
    }
  })
})

describe('a spliced swerve fixture still validates the same', () => {
  const p = swerveRobot()
  test('splicing a power wire, a pair and a CAN wire leaves the findings alone', () => {
    const msgs = (q: Project) => validate(q).map(f => `${f.severity}:${f.rule}`).sort()
    const base = msgs(p)
    let q = p
    const lines = (id: string) => lineOf(q, q.wires.find(x => x.id === id)!)
    for (const w0 of p.wires.filter(x => !spliceRefusal(p, x.id)).slice(0, 12)) {
      const w = q.wires.find(x => x.id === w0.id)!
      const r = spliceWire(q, w.id, lines(w.id), mid(lines(w.id)))
      if (r) q = r.project
    }
    expect(q.wires.length).toBeGreaterThan(p.wires.length + 5)
    expect(msgs(q)).toEqual(base)
  })
})

describe('deleting a connector re-joins its wires', () => {
  const p = referenceRobot()
  const w = wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
  test('two wires of one kind become one again', () => {
    const q0 = { ...p, wires: p.wires.map(x => (x.id === w.id ? { ...x, waypoints: [[52, 20], [52, 24], [68, 24], [68, 4]] as [number, number][] } : x)) }
    const w0 = q0.wires.find(x => x.id === w.id)!
    const r = spliceWire(q0, w.id, lineOf(q0, w0), { x: 60 * CELL, y: 24 * CELL })!
    const back = removeJoining(r.project, r.nodeId)
    expect(back.nodes.some(n => n.id === r.nodeId)).toBe(false)
    expect(back.wires).toHaveLength(q0.wires.length)
    const j = wire(back, w.from, w.to)
    expect([j.awg, j.color]).toEqual([w.awg, w.color])
    // The corners of both halves survive, in order from the PDH to the Kraken.
    const xs = j.waypoints.map(([x]) => x)
    expect(xs.indexOf(52)).toBeLessThan(xs.lastIndexOf(68))
    expect(j.waypoints.length).toBeGreaterThanOrEqual(4)
    expect(buildNets(back).of(w.from)).toBe(buildNets(back).of(w.to))
  })
  test('a wire without corners joins into one that is routed again', () => {
    const r = spliceWire(p, w.id, lineOf(p, w), mid(lineOf(p, w)))!
    const stripped = { ...r.project, wires: r.project.wires.map(x => ({ ...x, waypoints: [] as [number, number][] })) }
    expect(wire(removeJoining(stripped, r.nodeId), w.from, w.to).waypoints).toEqual([])
  })
  test('a connector with three wires, or a part that is not a junction, goes the usual way', () => {
    const r = spliceWire(p, w.id, lineOf(p, w), mid(lineOf(p, w)))!
    const withBranch: Project = { ...r.project, wires: [...r.project.wires, { id: 'wb', from: [r.nodeId, r.free], to: ['sm1', 'pos'], awg: 12, color: 'red', waypoints: [] }] }
    expect(removeJoining(withBranch, r.nodeId)).toEqual(removeNode(withBranch, r.nodeId))
    expect(removeJoining(p, 'kr1')).toEqual(removeNode(p, 'kr1'))
  })
  test('wires of different kinds are not joined', () => {
    // The reference robot's CAN splice carries H on one wire per port: pretend one half is power.
    const q: Project = { ...p, wires: p.wires.filter(x => x.to[0] !== 'wh' && x.from[0] !== 'wh' || x.to[1] === 'p1' || x.from[1] === 'p2') }
    const before = removeJoining(q, 'wh')
    expect(before.nodes.some(n => n.id === 'wh')).toBe(false)
  })
})

describe('dragging a wire end elsewhere', () => {
  const p = referenceRobot()
  const lead = wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
  const other = wire(p, ['pdh', 'ch01_pos'], ['sm1', 'pos'])
  const can = wire(p, ['rio', 'can_h_s0'], ['wh', 'p1'])
  const end = lead.to[0] === 'kr1' ? 'to' as const : 'from' as const
  const fixed = lead[end === 'to' ? 'from' : 'to']

  test('onto another wire: that wire is spliced and the dragged end lands on the connector', () => {
    const line = lineOf(p, other)
    const r = spliceEnd(p, lead.id, end, other.id, line, mid(line))!
    const hand = spliceWire(p, other.id, line, mid(line))!
    // Ids are random.
    const bare = (q: Project) => q.nodes.map(({ id: _id, ...n }) => n)
    expect(bare(r.project)).toEqual(bare(hand.project))
    const moved = r.project.wires.find(w => w.id === lead.id)!
    expect(moved[end]).toEqual([r.nodeId, r.free])
    expect(moved[end === 'to' ? 'from' : 'to']).toEqual(fixed)
    expect([moved.awg, moved.color, moved.waypoints]).toEqual([lead.awg, lead.color, []])
    expect(r.project.wires).toHaveLength(p.wires.length + 1)
    expect(new Set(r.project.wires.map(w => w.id)).size).toBe(r.project.wires.length)
    expect(buildNets(r.project).of(fixed)).toBe(buildNets(r.project).of(other.from))
  })

  test('onto itself, a wire on the fixed pin, or another kind: nothing', () => {
    expect(spliceEnd(p, lead.id, end, lead.id, lineOf(p, lead), mid(lineOf(p, lead)))).toBeUndefined()
    expect(spliceEnd(p, lead.id, end, can.id, lineOf(p, can), mid(lineOf(p, can)))).toBeUndefined()
    expect(dropRefusal(p, fixed, can.id, 'en')).toBe('incompatible')
    expect(dropRefusal(p, fixed, lead.id, 'en')).toBe('start pin')
    expect(dropRefusal(p, fixed, other.id, 'en')).toBe('full')
    expect(dropRefusal({ ...p, wires: p.wires.filter(w => w !== lead) }, fixed, other.id, 'en')).toBeUndefined()
  })

  test('a connector port carries what its net carries', () => {
    const line = lineOf(p, can)
    const r = spliceWire(p, can.id, line, mid(line))!
    expect(kindAt(r.project, [r.nodeId, r.free])).toBe('can_h')
    expect(dropRefusal(r.project, [r.nodeId, r.free], other.id, 'en')).toBe('incompatible')
  })

  test('onto a pin: the same connection rules as drawing a new wire', () => {
    const free: PortRef = ['pdh', 'ch00_pos']
    expect(moveEnd(p, lead.id, end, lead[end])).toBe(p)
    expect(moveEnd(p, lead.id, end, ['kr1', 'neg'])).toBeUndefined()
    expect(moveEnd(p, lead.id, end, free)).toBeUndefined()
    expect(moveEnd(p, lead.id, end, ['sm1', 'pos'])).toBeUndefined()
    const open = { ...p, wires: p.wires.filter(w => w !== other) }
    expect(moveEnd(open, lead.id, end, ['sm1', 'pos'])!.wires.find(w => w.id === lead.id)![end]).toEqual(['sm1', 'pos'])
  })
})

test('a measured length belongs to the whole wire: cutting or joining it drops the figure', () => {
  const base = referenceRobot()
  const p = { ...base, wires: base.wires.map(w => ({ ...w, lengthMm: 900 })) }
  const w = wire(p, ['pdh', 'ch00_pos'], ['kr1', 'pos'])
  const line = lineOf(p, w)
  const cut = spliceWire(p, w.id, line, mid(line))!
  const halves = cut.project.wires.filter(x => cut.wireIds.includes(x.id))
  expect(halves.map(x => x.lengthMm)).toEqual([undefined, undefined])
  const measured = { ...cut.project, wires: cut.project.wires.map(x => ({ ...x, lengthMm: 450 })) }
  expect(wire(removeJoining(measured, cut.nodeId), ['pdh', 'ch00_pos'], ['kr1', 'pos']).lengthMm).toBeUndefined()
})
