import { describe, expect, test } from 'bun:test'
import { autoRoute, crosses, portDir, route, splitLeads, toPath, toRoundedPath } from './route'
import type { Box, Pt, RouteEnd } from './route'
import { catalog } from './catalog'
import { referenceRobot, swerveRobot } from './engine/fixtures'
import { portPosition } from './project'
import type { PortRef, ProjectNode } from './project'

const L = { x: -1, y: 0 }, R = { x: 1, y: 0 }, U = { x: 0, y: -1 }, D = { x: 0, y: 1 }
const orthogonal = (pts: Pt[]) => pts.slice(1).every((q, i) => q.x === pts[i]!.x || q.y === pts[i]!.y)

describe('portDir', () => {
  test('points to the nearest edge', () => {
    expect(portDir({ x: 0, y: 5 }, 10, 10)).toEqual(L)
    expect(portDir({ x: 10, y: 5 }, 10, 10)).toEqual(R)
    expect(portDir({ x: 4, y: 1 }, 10, 10)).toEqual(U)
    expect(portDir({ x: 5, y: 9 }, 10, 10)).toEqual(D)
  })
})

describe('route', () => {
  test('facing ports get a Z through the middle column', () => {
    const pts = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, L)
    expect(pts).toEqual([{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 64 }, { x: 144, y: 64 }, { x: 160, y: 64 }])
    expect(toPath(pts)).toBe('M0,0 L16,0 L80,0 L80,64 L144,64 L160,64')
  })
  test('ports on the same side loop around the outside instead of crossing the body', () => {
    const pts = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, R)
    expect(pts.every(p => p.x <= 176)).toBe(true)
    expect(pts).toContainEqual({ x: 176, y: 0 })
    expect(pts).toContainEqual({ x: 176, y: 64 })
    expect(orthogonal(pts)).toBe(true)
  })
  test('lane shifts the middle leg by 8px steps', () => {
    const a = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, L, [], -0.5)
    const b = route({ x: 0, y: 0 }, R, { x: 160, y: 64 }, L, [], 0.5)
    expect(b[2]!.x - a[2]!.x).toBe(8)
  })
  test('passes through waypoints with right angles only', () => {
    const pts = route({ x: 0, y: 0 }, U, { x: 200, y: 100 }, L, [{ x: 96, y: -48 }, { x: 160, y: 32 }])
    expect(pts).toContainEqual({ x: 96, y: -48 })
    expect(pts).toContainEqual({ x: 160, y: 32 })
    expect(pts[1]).toEqual({ x: 0, y: -16 })
    expect(pts.at(-2)).toEqual({ x: 184, y: 100 })
    expect(orthogonal(pts)).toBe(true)
  })
  test('a port facing up is entered from above, not through the part below it', () => {
    const pts = route({ x: 0, y: 300 }, R, { x: 200, y: 100 }, U)
    expect(pts).toEqual([{ x: 0, y: 300 }, { x: 16, y: 300 }, { x: 16, y: 84 }, { x: 200, y: 84 }, { x: 200, y: 100 }])
    expect(route({ x: 0, y: 0 }, R, { x: 200, y: 100 }, U)).toEqual(
      [{ x: 0, y: 0 }, { x: 16, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 84 }, { x: 200, y: 100 }])
  })
  test('after the last waypoint, an up-facing port is still entered from above', () => {
    const pts = route({ x: 0, y: 300 }, R, { x: 200, y: 100 }, U, [{ x: 96, y: 200 }])
    expect(pts.slice(-3)).toEqual([{ x: 96, y: 84 }, { x: 200, y: 84 }, { x: 200, y: 100 }])
  })
  test('mixed directions and vertical pairs stay orthogonal', () => {
    for (const [ds, dt] of [[R, D], [U, L], [D, U], [U, U], [D, D]] as const) {
      expect(orthogonal(route({ x: 10, y: 20 }, ds, { x: 130, y: 210 }, dt))).toBe(true)
    }
  })
})

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
const end = (p: Pt, b: Box, pins: Pt[] = []): RouteEnd => ({ p, box: b, pins })
const segs = (pts: Pt[]) => pts.slice(1).map((q, i) => [pts[i]!, q] as const)
/** Does the axis-aligned segment a-b enter the open interior of box b? */
const cuts = ([a, b]: readonly [Pt, Pt], r: Box) =>
  Math.max(a.x, b.x) > r.x && Math.min(a.x, b.x) < r.x + r.w && Math.max(a.y, b.y) > r.y && Math.min(a.y, b.y) < r.y + r.h

describe('autoRoute', () => {
  test('goes around a part placed between two pins', () => {
    const wall = box(96, -64, 64, 160)
    const pts = autoRoute(end({ x: 32, y: 16 }, box(0, 0, 32, 32)), end({ x: 224, y: 16 }, box(224, 0, 32, 32)), [wall])!
    expect(pts).not.toBeNull()
    expect(orthogonal(pts)).toBe(true)
    expect(segs(pts).some(s => cuts(s, wall))).toBe(false)
    // Half a cell of clearance: nothing runs closer than 8px to the wall.
    expect(segs(pts).some(s => cuts(s, box(88, -72, 80, 176)))).toBe(false)
  })
  test('adjacent parts are joined through their facing edges', () => {
    // A pin deep inside the left part, a pin deep inside the right part.
    const A = box(0, 0, 144, 64), B = box(192, 0, 192, 160)
    const pts = autoRoute(end({ x: 130, y: 20 }, A), end({ x: 200, y: 60 }, B), [])!
    const { leads } = splitLeads(pts, A, B)
    expect(leads[0]!.at(-1)).toEqual({ x: 144, y: 20 })
    expect(leads[1]![0]).toEqual({ x: 192, y: 60 })
    expect(pts.every(p => p.x >= 130 && p.x <= 200)).toBe(true)
  })
  test('enters by the edge nearest the target pin, going around the part rather than across it', () => {
    // A SPARK MAX beside a NEO whose phase pins sit at its far end: the wire loops round the motor.
    const A = box(0, 0, 144, 64), B = box(192, -32, 192, 128)
    const pts = autoRoute(end({ x: 130, y: 30 }, A), end({ x: 377, y: 32 }, B), [])!
    const { leads } = splitLeads(pts, A, B)
    expect(leads[1]).toEqual([{ x: 384, y: 32 }, { x: 377, y: 32 }])
    expect(segs(pts.slice(1, -1)).some(sg => cuts(sg, B))).toBe(false)
  })
  test('only the leads run inside the end parts, and no segment enters any other part', () => {
    const A = box(0, 0, 64, 64), B = box(400, 200, 64, 96)
    const others = [box(128, -32, 64, 128), box(240, 160, 96, 96), box(64, 192, 128, 32)]
    const pts = autoRoute(end({ x: 20, y: 40 }, A), end({ x: 440, y: 250 }, B), others)!
    expect(pts).not.toBeNull()
    for (const r of others) expect(segs(pts).some(s => cuts(s, r))).toBe(false)
    const { leads, main } = splitLeads(pts, A, B)
    expect(leads[0]!.length).toBeGreaterThan(1)
    expect(leads[1]!.length).toBeGreaterThan(1)
    expect(segs(main).some(s => cuts(s, A) || cuts(s, B))).toBe(false)
  })
  test('a lead leaves by another edge rather than cross a pin of its own part', () => {
    const A = box(0, 0, 64, 64)
    // The nearest edge (left) is behind a second pin; the route must leave another way.
    const pts = autoRoute(end({ x: 20, y: 32 }, A, [{ x: 8, y: 32 }]), end({ x: -200, y: 32 }, box(-232, 16, 32, 32)), [])!
    expect(segs(pts.slice(0, 2)).some(([a, b]) => Math.min(a.x, b.x) <= 8 && a.y === 32)).toBe(false)
  })
  test('returns null when a part is boxed in, so the caller falls back', () => {
    const A = box(0, 0, 32, 32)
    const ring = [box(-32, -32, 96, 32), box(-32, 32, 96, 32), box(-32, 0, 32, 32), box(32, 0, 32, 32)]
    expect(autoRoute(end({ x: 16, y: 16 }, A), end({ x: 300, y: 16 }, box(300, 0, 32, 32)), ring)).toBeNull()
  })
  test('a wire beside one already drawn takes the next lane, half a cell away, instead of running on top of it', () => {
    const A = box(0, 0, 32, 64), B = box(160, 0, 32, 64), wall = box(64, -32, 64, 128)
    const first = autoRoute(end({ x: 32, y: 24 }, A), end({ x: 160, y: 24 }, B), [wall])!
    const second = autoRoute(end({ x: 32, y: 40 }, A), end({ x: 160, y: 40 }, B), [wall], [first])!
    const overlap = segs(first).some(([a, b]) => segs(second).some(([c, d]) => {
      const h = a.y === b.y && c.y === d.y && a.y === c.y, v = a.x === b.x && c.x === d.x && a.x === c.x
      if (!h && !v) return false
      const k = h ? 'x' : 'y'
      return Math.min(Math.max(a[k], b[k]), Math.max(c[k], d[k])) - Math.max(Math.min(a[k], b[k]), Math.min(c[k], d[k])) > 0
    }))
    expect(overlap).toBe(false)
    const lane = (pts: Pt[]) => pts.filter(p => p.y < -32).map(p => p.y)[0] ?? pts.filter(p => p.y > 96).map(p => p.y)[0]
    expect(Math.abs(lane(first)! - lane(second)!)).toBeGreaterThanOrEqual(8)
  })
})

describe('route with corners', () => {
  test('a corner straight ahead of the port, nearer than the stub, leaves no spur', () => {
    const pts = route({ x: 0, y: 0 }, R, { x: 100, y: 100 }, L, [{ x: 8, y: 0 }, { x: 8, y: 100 }])
    expect(pts.every(p => p.x <= 100)).toBe(true)
    expect(pts.some(p => p.x === 16 && p.y === 0)).toBe(false)
  })
})

describe('toRoundedPath', () => {
  test('rounds corners by at most r and keeps the ends', () => {
    expect(toRoundedPath([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }])).toBe('M0,0 L17,0 Q20,0 20,3 L20,20')
    expect(toRoundedPath([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 20 }])).toBe('M0,0 L1,0 Q2,0 2,1 L2,20')
  })
})

describe('splitLeads', () => {
  test('cuts the polyline where it leaves each end body', () => {
    const A = box(0, 0, 64, 64), B = box(200, 0, 64, 64)
    const { leads, main } = splitLeads([{ x: 20, y: 20 }, { x: 100, y: 20 }, { x: 100, y: 40 }, { x: 230, y: 40 }], A, B)
    expect(leads[0]).toEqual([{ x: 20, y: 20 }, { x: 64, y: 20 }])
    expect(main).toEqual([{ x: 64, y: 20 }, { x: 100, y: 20 }, { x: 100, y: 40 }, { x: 200, y: 40 }])
    expect(leads[1]).toEqual([{ x: 200, y: 40 }, { x: 230, y: 40 }])
  })
  test('a pin on the body edge has no lead', () => {
    const { leads, main } = splitLeads([{ x: 64, y: 20 }, { x: 200, y: 20 }], box(0, 0, 64, 64), box(200, 0, 64, 64))
    expect(leads).toEqual([[], []])
    expect(main).toEqual([{ x: 64, y: 20 }, { x: 200, y: 20 }])
  })
})

describe('default routes on the built-in robots', () => {
  const C = 16
  for (const [name, make] of [['swerve', swerveRobot], ['reference', referenceRobot]] as const) {
    test(`${name} without corners: every wire avoids every other part, and no lead passes over a pin of its part`, () => {
      const p = make()
      const boxOf = (id: string): Box => {
        const n = p.nodes.find(x => x.id === id)!, d = catalog[n.device]!, t = n.rotation % 180 !== 0
        return { x: n.x * C, y: n.y * C, w: (t ? d.height : d.width) * C, h: (t ? d.width : d.height) * C }
      }
      const at = (n: ProjectNode, port: string) => {
        const q = portPosition(n, catalog[n.device]!, port)
        return { x: q.x * C, y: q.y * C }
      }
      const end = ([id, port]: PortRef): RouteEnd => {
        const n = p.nodes.find(x => x.id === id)!
        return { p: at(n, port), box: boxOf(id), pins: catalog[n.device]!.ports.filter(x => x.id !== port).map(x => at(n, x.id)) }
      }
      const bad: string[] = []
      for (const w of p.wires) {
        const others = p.nodes.filter(n => n.id !== w.from[0] && n.id !== w.to[0])
        const s = end(w.from), t = end(w.to)
        const pts = autoRoute(s, t, others.map(n => boxOf(n.id)))
        if (!pts) { bad.push(`${w.id}: no route`); continue }
        for (const sg of segs(pts)) for (const n of others) if (cuts(sg, boxOf(n.id))) bad.push(`${w.id} crosses ${n.id}`)
        const near = (q: Pt, [a, b]: readonly [Pt, Pt]) => Math.hypot(q.x - Math.max(Math.min(a.x, b.x), Math.min(q.x, Math.max(a.x, b.x))), q.y - Math.max(Math.min(a.y, b.y), Math.min(q.y, Math.max(a.y, b.y)))) < 4
        // A pin hemmed in on all four sides (e.g. the middle pin of a 3-pin header) cannot avoid its neighbours.
        const hemmed = (e: RouteEnd) => [L, R, U, D].every((d) => {
          const edge = { x: d.x < 0 ? e.box.x : d.x > 0 ? e.box.x + e.box.w : e.p.x, y: d.y < 0 ? e.box.y : d.y > 0 ? e.box.y + e.box.h : e.p.y }
          return e.pins.some(q => near(q, [e.p, edge]))
        })
        const { leads } = splitLeads(pts, s.box, t.box)
        leads.forEach((l, i) => {
          const e = [s, t][i]!
          if (hemmed(e)) return
          for (const q of e.pins) if (segs(l).some(sg => near(q, sg))) bad.push(`${w.id} lead over a pin at ${q.x},${q.y}`)
        })
      }
      expect(bad).toEqual([])
    })
  }
})

test('crosses: a leg through a box counts, one along its edge or beside it does not', () => {
  const b = { x: 10, y: 10, w: 20, h: 20 }
  expect(crosses([{ x: 0, y: 20 }, { x: 40, y: 20 }], b)).toBe(true)
  expect(crosses([{ x: 0, y: 10 }, { x: 40, y: 10 }], b)).toBe(false)
  expect(crosses([{ x: 0, y: 0 }, { x: 0, y: 40 }, { x: 5, y: 40 }], b)).toBe(false)
  expect(crosses([{ x: 20, y: 0 }, { x: 20, y: 15 }], b)).toBe(true)
})

