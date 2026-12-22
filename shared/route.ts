// Orthogonal wire routing in canvas pixels. Pure so it can be tested without the canvas.
export interface Pt { x: number; y: number }

const DIRS: Pt[] = [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }]

/** Outward direction of a port at `rel` inside a w x h box: toward its nearest edge. */
export function portDir(rel: Pt, w: number, h: number): Pt {
  const d = [rel.x, w - rel.x, rel.y, h - rel.y]
  return DIRS[d.indexOf(Math.min(...d))]!
}

const snap8 = (v: number) => Math.round(v / 8) * 8

/**
 * Route from port `s` (leaving along `ds`) to port `t` (entered against `dt`): a short stub out of each port,
 * then right-angle legs. With waypoints, legs run horizontal-first through each one. `lane` shifts the middle
 * leg by 8px steps so parallel wires between the same parts stay apart.
 */
export function route(s: Pt, ds: Pt, t: Pt, dt: Pt, waypoints: Pt[] = [], lane = 0, stub = 16): Pt[] {
  const a = { x: s.x + ds.x * stub, y: s.y + ds.y * stub }
  const b = { x: t.x + dt.x * stub, y: t.y + dt.y * stub }
  const mid: Pt[] = []
  if (waypoints.length) {
    let p = a
    for (const q of waypoints) {
      // Leave the first stub along its own axis; other legs go horizontal first.
      mid.push(p === a && ds.x === 0 ? { x: p.x, y: q.y } : { x: q.x, y: p.y }, q)
      p = q
    }
    // Reach b from the side its port faces, so the last leg does not cut through the part.
    const vertical = dt.x === 0
    const outside = vertical ? (p.y - b.y) * dt.y > 0 : (p.x - b.x) * dt.x > 0
    mid.push(vertical === outside ? { x: b.x, y: p.y } : { x: p.x, y: b.y })
  }
  else {
    const off = lane * 8
    const hs = ds.y === 0, ht = dt.y === 0
    if (hs && ht) {
      if (ds.x === dt.x) {
        const x = (ds.x > 0 ? Math.max(a.x, b.x) : Math.min(a.x, b.x)) + off * ds.x
        mid.push({ x, y: a.y }, { x, y: b.y })
      }
      else if ((b.x - a.x) * ds.x >= 0) {
        const x = snap8((a.x + b.x) / 2) + off
        mid.push({ x, y: a.y }, { x, y: b.y })
      }
      else {
        const y = snap8((a.y + b.y) / 2) + off
        mid.push({ x: a.x, y }, { x: b.x, y })
      }
    }
    else if (!hs && !ht) {
      if (ds.y === dt.y) {
        const y = (ds.y > 0 ? Math.max(a.y, b.y) : Math.min(a.y, b.y)) + off * ds.y
        mid.push({ x: a.x, y }, { x: b.x, y })
      }
      else if ((b.y - a.y) * ds.y >= 0) {
        const y = snap8((a.y + b.y) / 2) + off
        mid.push({ x: a.x, y }, { x: b.x, y })
      }
      else {
        const x = snap8((a.x + b.x) / 2) + off
        mid.push({ x, y: a.y }, { x, y: b.y })
      }
    }
    else {
      // One corner. Prefer the one whose last leg enters b from outside the part; else turn first.
      const fits = hs ? (b.x - a.x) * ds.x >= 0 && (a.y - b.y) * dt.y > 0 : (b.y - a.y) * ds.y >= 0 && (a.x - b.x) * dt.x > 0
      mid.push(hs === fits ? { x: b.x, y: a.y } : { x: a.x, y: b.y })
    }
  }
  return [s, a, ...mid, b, t]
}

export const toPath = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')

/** Axis-aligned rectangle in canvas pixels (a part's body). */
export interface Box { x: number; y: number; w: number; h: number }
/** One end of a wire: the pin, its part's body and the part's other pins (all in canvas pixels). */
export interface RouteEnd { p: Pt; box: Box; pins: Pt[] }

const LANE = 16 // free-space lanes run on half-cells: exactly half a cell clear of grid-aligned bodies
const BEND = 40 // a bend costs as much as this many pixels of wire
const LEAD = 2 // a pixel of lead inside the part's own body costs this much
const PIN_R = 5 // a lead closer than this to another pin of its part, ahead of its own pin, passes over it
const MARGIN = 48
const FAR = 2000 // extra cost of leaving by an edge other than the nearest one

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const strictlyIn = (p: Pt, b: Box) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h

/** Distance from q to the axis-aligned segment a-b. */
function segDist(q: Pt, a: Pt, b: Pt) {
  return Math.hypot(q.x - clamp(q.x, Math.min(a.x, b.x), Math.max(a.x, b.x)), q.y - clamp(q.y, Math.min(a.y, b.y), Math.max(a.y, b.y)))
}

/** The four ways out of a part: a straight lead from the pin to each edge, then `stub` px into free space. */
function exits({ p, box: b, pins }: RouteEnd, stub: number) {
  const out = DIRS.map((d, i) => {
    const e = { x: d.x < 0 ? b.x : d.x > 0 ? b.x + b.w : p.x, y: d.y < 0 ? b.y : d.y > 0 ? b.y + b.h : p.y }
    const over = pins.some(q => (q.x - p.x) * d.x + (q.y - p.y) * d.y > 0 && segDist(q, p, e) < PIN_R)
    const len = Math.abs(e.x - p.x) + Math.abs(e.y - p.y)
    return { d: i, e, c: { x: e.x + d.x * stub, y: e.y + d.y * stub }, len, cost: len * LEAD + (over ? 1e5 : 0) }
  })
  // The nearest edge wins unless it is blocked or passes over a pin: a long lead across the image is worse than a detour.
  const nearest = Math.min(...out.map(x => x.len))
  for (const x of out) if (x.len > nearest + 1) x.cost += FAR
  return out
}

const OPP = [1, 0, 3, 2]

/**
 * Default route around every part body: a lead from the pin to the edge of its own body (another edge when the
 * nearest one would pass over a pin of the same part), then orthogonal legs on half-cell lanes that stay clear of
 * every body (both end parts included, 8px less the lane nudge), then the lead into the target. A* over the lane grid, bends penalised.
 * `lane` nudges the lanes so parallel wires between the same parts do not coincide. Null when no free path exists.
 */
export function autoRoute(s: RouteEnd, t: RouteEnd, obstacles: Box[], lane = 0): Pt[] | null {
  // Lanes spaced 5px apart (wider than the thickest usual wire), never closer than 2px to a body.
  const o = clamp(lane * 5, -6, 6)
  const clear = 8 - Math.abs(o)
  const bodies = [s.box, t.box, ...obstacles]
  const near = [s.box, t.box]
  const all = (bs: Box[]) => ({
    x0: Math.min(...bs.map(b => b.x)) - MARGIN, y0: Math.min(...bs.map(b => b.y)) - MARGIN,
    x1: Math.max(...bs.map(b => b.x + b.w)) + MARGIN, y1: Math.max(...bs.map(b => b.y + b.h)) + MARGIN,
  })
  return search(s, t, bodies, all(near), o, clear) ?? search(s, t, bodies, all(bodies), o, clear)
}

function search(s: RouteEnd, t: RouteEnd, bodies: Box[], r: { x0: number; y0: number; x1: number; y1: number }, o: number, clear: number): Pt[] | null {
  // The stub out of each body grows with the lane too, so parallel wires leaving one edge stay apart.
  const xo = exits(s, 8 + o), xt = exits(t, 8 + o)
  const lines = (lo: number, hi: number, extra: number[]) => {
    const v: number[] = []
    for (let k = Math.ceil((lo - LANE / 2 - o) / LANE); k * LANE + LANE / 2 + o <= hi; k++) v.push(k * LANE + LANE / 2 + o)
    for (const e of extra) if (e >= lo && e <= hi) v.push(e)
    return [...new Set(v)].sort((a, b) => a - b)
  }
  const ends = [...xo, ...xt]
  const xs = lines(r.x0, r.x1, [s.p.x, t.p.x, ...ends.map(x => x.c.x)])
  const ys = lines(r.y0, r.y1, [s.p.y, t.p.y, ...ends.map(x => x.c.y)])
  const nx = xs.length, ny = ys.length, n = nx * ny
  // Neighbouring nodes are at most one lane (16px) apart and an inflated body is wider than that, so a leg between two
  // free nodes cannot pass through a body: testing nodes is enough.
  const blocked = new Uint8Array(n)
  for (const b of bodies) {
    const ix = xs.flatMap((x, i) => (x > b.x - clear && x < b.x + b.w + clear ? [i] : []))
    for (let j = 0; j < ny; j++) {
      if (ys[j]! <= b.y - clear || ys[j]! >= b.y + b.h + clear) continue
      for (const i of ix) blocked[j * nx + i] = 1
    }
  }
  const node = (p: Pt) => {
    const i = xs.indexOf(p.x), j = ys.indexOf(p.y)
    return i < 0 || j < 0 || blocked[j * nx + i] ? -1 : j * nx + i
  }
  const goals = new Map<number, { d: number; cost: number; k: number }[]>()
  xt.forEach((x, k) => {
    const id = node(x.c)
    if (id >= 0) goals.set(id, [...goals.get(id) ?? [], { d: x.d, cost: x.cost, k }])
  })
  if (!goals.size) return null
  const h = (id: number) => {
    const x = xs[id % nx]!, y = ys[(id / nx) | 0]!
    let best = Infinity
    for (const q of xt) best = Math.min(best, Math.abs(x - q.c.x) + Math.abs(y - q.c.y) + q.cost)
    return best
  }

  // States: node * 4 + direction of travel; 4n + k is "arrived through target exit k".
  const g = new Float64Array(n * 4 + 4).fill(Infinity)
  const from = new Int32Array(n * 4 + 4).fill(-1)
  const done = new Uint8Array(n * 4 + 4)
  // Binary min-heap of states keyed by f, ties to the longer partial path (fewer expansions), then the lower state id
  // so routes are deterministic.
  const hf: number[] = [], hg: number[] = [], hs: number[] = []
  const less = (a: number, b: number) => hf[a]! < hf[b]! || (hf[a] === hf[b] && (hg[a]! > hg[b]! || (hg[a] === hg[b] && hs[a]! < hs[b]!)))
  const swap = (a: number, b: number) => {
    const f = hf[a]!, c = hg[a]!, st = hs[a]!
    hf[a] = hf[b]!; hg[a] = hg[b]!; hs[a] = hs[b]!; hf[b] = f; hg[b] = c; hs[b] = st
  }
  const push = (st: number, cost: number, f: number) => {
    g[st] = cost
    let i = hf.push(f) - 1
    hg.push(cost)
    hs.push(st)
    while (i > 0 && less(i, (i - 1) >> 1)) { swap(i, (i - 1) >> 1); i = (i - 1) >> 1 }
  }
  const pop = () => {
    const top = hs[0]!
    const f = hf.pop()!, c = hg.pop()!, st = hs.pop()!
    if (hf.length) {
      hf[0] = f; hg[0] = c; hs[0] = st
      for (let i = 0; ;) {
        const l = 2 * i + 1
        let m = i
        if (l < hf.length && less(l, m)) m = l
        if (l + 1 < hf.length && less(l + 1, m)) m = l + 1
        if (m === i) break
        swap(i, m)
        i = m
      }
    }
    return top
  }
  for (const x of xo) {
    const id = node(x.c)
    if (id >= 0 && x.cost < g[id * 4 + x.d]!) push(id * 4 + x.d, x.cost, x.cost + h(id))
  }
  while (hf.length) {
    const st = pop()
    if (done[st]) continue
    done[st] = 1
    if (st >= n * 4) return path(st - n * 4)
    const id = st >> 2, dir = st & 3, cost = g[st]!
    for (const goal of goals.get(id) ?? []) {
      const v = n * 4 + goal.k, c = cost + (dir === OPP[goal.d] ? 0 : BEND) + goal.cost
      if (c < g[v]!) { from[v] = st; push(v, c, c) }
    }
    const i = id % nx, j = (id / nx) | 0
    for (let nd = 0; nd < 4; nd++) {
      if (nd === OPP[dir]) continue
      const ni = i + DIRS[nd]!.x, nj = j + DIRS[nd]!.y
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue
      const nid = nj * nx + ni
      if (blocked[nid]) continue
      const c = cost + Math.abs(xs[ni]! - xs[i]!) + Math.abs(ys[nj]! - ys[j]!) + (nd === dir ? 0 : BEND)
      const ns = nid * 4 + nd
      if (c < g[ns]!) { from[ns] = st; push(ns, c, c + h(nid)) }
    }
  }
  return null

  function path(k: number): Pt[] {
    const mid: Pt[] = []
    let st = from[n * 4 + k]!, first = st
    while (st >= 0) { first = st; mid.unshift({ x: xs[(st >> 2) % nx]!, y: ys[((st >> 2) / nx) | 0]! }); st = from[st]! }
    const out = [s.p, xo[first & 3]!.e, ...mid, xt[k]!.e, t.p]
    // Drop repeated and collinear points.
    return out.filter((q, i) => {
      const a = out[i - 1], b = out[i + 1]
      if (!a || !b) return true
      return !((a.x === q.x && q.x === b.x) || (a.y === q.y && q.y === b.y))
    })
  }
}

/** Splits a wire into the leads inside its own end bodies (drawn thin, so the product image stays visible) and the rest. */
export function splitLeads(pts: Pt[], sBox: Box, tBox: Box): { leads: [Pt[], Pt[]]; main: Pt[] } {
  const cut = (line: Pt[], b: Box) => {
    if (!strictlyIn(line[0]!, b)) return { lead: [] as Pt[], rest: line }
    let i = 1
    while (i < line.length && strictlyIn(line[i]!, b)) i++
    if (i === line.length) return { lead: line, rest: [] as Pt[] }
    const q = line[i]!
    const x = { x: clamp(q.x, b.x, b.x + b.w), y: clamp(q.y, b.y, b.y + b.h) }
    return { lead: [...line.slice(0, i), x], rest: [x, ...line.slice(i)] }
  }
  const a = cut(pts, sBox)
  if (!a.rest.length) return { leads: [a.lead, []], main: [] }
  const b = cut([...a.rest].reverse(), tBox)
  return { leads: [a.lead, b.lead.reverse()], main: b.rest.reverse() }
}
