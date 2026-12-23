// The automatic layout of a whole project outside the canvas: the same routes the app draws (parts at rest), used by the
// layout metrics in tests and tools. Mirrors the full pass of app/utils/wireRouter.ts.
import { catalog } from './catalog'
import { nodeBox, portPosition } from './project'
import type { PortRef, Project } from './project'
import { autoRoute, portDir, route } from './route'
import type { Pt, RouteEnd } from './route'

const CELL = 16
export type End = RouteEnd & { dir: Pt }

/** Pin centre, outward direction, body box and the part's other pins of a port, in canvas pixels. */
export function endOf(p: Project, ref: PortRef): End | undefined {
  const n = p.nodes.find(x => x.id === ref[0]), def = n && catalog[n.device]
  if (!n || !def) return undefined
  const b = nodeBox(n)
  const at = (id: string) => { const q = portPosition(n, def, id); return { x: q.x * CELL, y: q.y * CELL } }
  const me = at(ref[1])
  return {
    p: me,
    dir: portDir({ x: me.x / CELL - n.x, y: me.y / CELL - n.y }, b.w, b.h),
    box: { x: b.x * CELL, y: b.y * CELL, w: b.w * CELL, h: b.h * CELL },
    pins: def.ports.filter(q => q.id !== ref[1]).map(q => at(q.id)),
  }
}

/**
 * The order to lay out wires that have no corners: wires leaving one part by the same edge go in a row, each row in the
 * order that nests: those heading to the far side (down or right) from the last pin to the first, the others from the
 * first to the last. The first one takes the lane nearest the part, so a later one turns farther out and never crosses
 * the stubs before it: a row of pins becomes a comb. Rows keep the order they first appear in.
 */
export function layoutOrder<W>(wires: W[], ends: (w: W) => readonly [End | undefined, End | undefined], part: (w: W) => string): W[] {
  const rows = new Map<string, { w: W; prio: number }[]>()
  for (const w of wires) {
    const [s, t] = ends(w)
    let key = part(w), prio = 0
    if (s && t) {
      const h = s.dir.x !== 0
      key += `|${s.dir.x},${s.dir.y}`
      const along = h ? s.p.y : s.p.x, away = h ? t.p.y - s.p.y : t.p.x - s.p.x
      prio = away >= 0 ? -along : along
    }
    rows.set(key, [...rows.get(key) ?? [], { w, prio }])
  }
  return [...rows.values()].flatMap(r => [...r].sort((a, b) => a.prio - b.prio).map(x => x.w))
}

/** Every wire's route: wires with corners as drawn, the rest laid out one after another around the parts. */
export function routeAll(p: Project): Map<string, Pt[]> {
  const out = new Map<string, Pt[]>()
  const taken: Pt[][] = []
  // A virtual wire has no path: it takes no room and no lane.
  const wires = p.wires.filter(w => !w.virtual)
  const ends = new Map(wires.map(w => [w.id, [endOf(p, w.from), endOf(p, w.to)] as const]))
  for (const w of wires) {
    const [s, t] = ends.get(w.id)!
    if (s && t && w.waypoints.length) {
      const r = route(s.p, s.dir, t.p, t.dir, w.waypoints.map(([x, y]) => ({ x: x * CELL, y: y * CELL })))
      out.set(w.id, r)
      taken.push(r)
    }
  }
  const boxes = p.nodes.map(n => ({ id: n.id, ...(b => ({ x: b.x * CELL, y: b.y * CELL, w: b.w * CELL, h: b.h * CELL }))(nodeBox(n)) }))
  const todo = layoutOrder(wires.filter(w => !w.waypoints.length), w => ends.get(w.id)!, w => w.from[0])
  for (const w of todo) {
    const [s, t] = ends.get(w.id)!
    if (!s || !t) continue
    const r = autoRoute(s, t, boxes.filter(b => b.id !== w.from[0] && b.id !== w.to[0]), taken) ?? route(s.p, s.dir, t.p, t.dir)
    out.set(w.id, r)
    taken.push(r)
  }
  return out
}

/**
 * Layout quality of a set of routes: pieces of two different wires lying on the same line and overlapping (`overlaps`
 * counts such pairs of segments; `length` is their total in px), perpendicular `crossings` of two wires, and wires that cross the inside of a part that is not
 * one of their ends (`throughParts`).
 */
export function layoutMetrics(p: Project, routes: Map<string, Pt[]>) {
  const segs = [...routes].flatMap(([id, pts]) => pts.slice(1).map((b, i) => ({ id, a: pts[i]!, b })).filter(s => s.a.x !== s.b.x || s.a.y !== s.b.y))
  let overlaps = 0, length = 0
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i]!, t = segs[j]!
      if (s.id === t.id) continue
      const hs = s.a.y === s.b.y, ht = t.a.y === t.b.y
      if (hs !== ht || (hs ? s.a.y !== t.a.y : s.a.x !== t.a.x)) continue
      const [s0, s1] = hs ? [Math.min(s.a.x, s.b.x), Math.max(s.a.x, s.b.x)] : [Math.min(s.a.y, s.b.y), Math.max(s.a.y, s.b.y)]
      const [t0, t1] = ht ? [Math.min(t.a.x, t.b.x), Math.max(t.a.x, t.b.x)] : [Math.min(t.a.y, t.b.y), Math.max(t.a.y, t.b.y)]
      const o = Math.min(s1, t1) - Math.max(s0, t0)
      if (o > 1) { overlaps++; length += o }
    }
  }
  // Perpendicular crossings of two different wires (a wire passing over another).
  let crossings = 0
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i]!, t = segs[j]!
      if (s.id === t.id || (s.a.y === s.b.y) === (t.a.y === t.b.y)) continue
      const [h, v] = s.a.y === s.b.y ? [s, t] : [t, s]
      if (v.a.x > Math.min(h.a.x, h.b.x) && v.a.x < Math.max(h.a.x, h.b.x) && h.a.y > Math.min(v.a.y, v.b.y) && h.a.y < Math.max(v.a.y, v.b.y)) crossings++
    }
  }
  let throughParts = 0
  for (const w of p.wires) {
    const r = routes.get(w.id)
    if (!r) continue
    for (const n of p.nodes) {
      if (n.id === w.from[0] || n.id === w.to[0]) continue
      const b = nodeBox(n), x0 = b.x * CELL, y0 = b.y * CELL, x1 = (b.x + b.w) * CELL, y1 = (b.y + b.h) * CELL
      if (r.slice(1).some((q, i) => { const a = r[i]!; return Math.max(a.x, q.x) > x0 && Math.min(a.x, q.x) < x1 && Math.max(a.y, q.y) > y0 && Math.min(a.y, q.y) < y1 })) throughParts++
    }
  }
  return { overlaps, length, crossings, throughParts }
}
