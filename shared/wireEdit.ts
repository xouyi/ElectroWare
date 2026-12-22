// Pure helpers for reshaping a wire by hand. A wire's shown route is [pin, ...inner, pin]; the inner points are
// what gets stored as its waypoints, and `route()` keeps every leg between them orthogonal.
import type { Pt } from './route'

const same = (a: Pt, b: Pt) => a.x === b.x && a.y === b.y
const collinear = (a: Pt, q: Pt, p: Pt) => (a.x === q.x && q.x === p.x) || (a.y === q.y && q.y === p.y)

/**
 * The polyline without repeated or collinear points; a run that doubles back is cut at its turning point. Points in
 * `keep` (corners the user added on a straight run) stay even when collinear.
 */
export function simplify(points: Pt[], keep: Pt[] = []): Pt[] {
  const kept = (p: Pt) => keep.some(k => same(k, p))
  const out: Pt[] = []
  for (const p of points) {
    while (out.length >= 2 && collinear(out.at(-2)!, out.at(-1)!, p) && !kept(out.at(-1)!)) out.pop()
    if (!out.length || !same(out.at(-1)!, p)) out.push(p)
  }
  return out
}

/** Pin, simplified inner points (the stub ends stay even on a straight run), pin. */
export function chain(pts: Pt[], keep: Pt[] = []): Pt[] {
  return [pts[0]!, ...simplify(pts.slice(1, -1), keep), pts.at(-1)!]
}

/** Waypoints of a full chain: a stub end that only continues the pin's straight line is not a corner and is dropped. */
const inner = (f: Pt[], keep: Pt[] = []) => {
  const all = simplify(f, keep)
  return all.length > 2 ? all.slice(1, -1) : []
}

/** Waypoints with a corner added at `at` on run k (between f[k] and f[k+1]); it stays though it lies on a straight line. */
export function withCorner(f: Pt[], k: number, at: Pt): Pt[] {
  return inner([...f.slice(0, k + 1), at, ...f.slice(k + 1)], [at])
}

/** Runs [k, k+1] that can be moved sideways: every run of a wire with at least one point between its pins. */
export const movable = (f: Pt[], k: number) => f.length >= 3 && k >= 0 && k <= f.length - 2

/** Size of the stub (px) that stays on the pin line when a run leaving a pin is moved. */
const STUB = 8

/** The chain with a coincident corner pair inserted `stub` px from the pin on run 0 (or on the last run), so that run's far part can slide. */
function splitEnd(f: Pt[], last: boolean): Pt[] {
  const [pin, next] = last ? [f.at(-1)!, f.at(-2)!] : [f[0]!, f[1]!]
  const len = Math.hypot(next.x - pin.x, next.y - pin.y)
  const d = Math.min(STUB, len / 2)
  const s = { x: pin.x + ((next.x - pin.x) / len) * d, y: pin.y + ((next.y - pin.y) / len) * d }
  return last ? [...f.slice(0, -1), { ...s }, { ...s }, pin] : [pin, { ...s }, { ...s }, ...f.slice(1)]
}

/** Waypoints after dragging run k to `to` (snapped by the caller): both its points take the pointer's coordinate across the run. */
export function moveSegment(f: Pt[], k: number, to: Pt): Pt[] {
  // A run leaving a pin keeps a short stub at the pin: a corner pair is inserted and the run behind it moves.
  if (k === 0 || k === f.length - 2) {
    const last = k !== 0
    if (f[k]!.x === f[k + 1]!.x && f[k]!.y === f[k + 1]!.y) return inner(f)
    return moveSegment(splitEnd(f, last), last ? k : 2, to)
  }
  // A run that only continues the one before (or after) it, split there by an added corner: that end stays put and a
  // knee is inserted, so only this part of the line moves.
  const through = (a: Pt, b: Pt, c: Pt) => !same(a, b) && !same(b, c) && collinear(a, b, c)
  if (k > 1 && through(f[k - 1]!, f[k]!, f[k + 1]!)) return moveSegment([...f.slice(0, k + 1), { ...f[k]! }, ...f.slice(k + 1)], k + 1, to)
  if (k + 2 < f.length - 1 && through(f[k]!, f[k + 1]!, f[k + 2]!)) return moveSegment([...f.slice(0, k + 2), { ...f[k + 1]! }, ...f.slice(k + 2)], k, to)
  const horiz = f[k]!.y === f[k + 1]!.y
  const next = f.map(p => ({ ...p }))
  for (const j of [k, k + 1]) {
    if (horiz) next[j]!.y = to.y
    else next[j]!.x = to.x
  }
  return inner(next)
}

/** Indices of the points where the route really turns. */
export const turns = (f: Pt[]) => f.flatMap((p, i) => (i && i < f.length - 1 && !collinear(f[i - 1]!, p, f[i + 1]!) ? [i] : []))

/** Waypoints after dragging corner i to `to`: the two runs meeting there stay orthogonal; a pin end stays put. */
export function moveCorner(f: Pt[], i: number, to: Pt): Pt[] {
  const next = f.map(p => ({ ...p }))
  for (const j of [i - 1, i + 1]) {
    if (j === 0 || j === f.length - 1) continue
    if (f[j]!.y === f[i]!.y) next[j]!.y = to.y
    else next[j]!.x = to.x
  }
  next[i] = { ...to }
  return inner(next)
}

/** The corner that makes a leg from `from` to `to` orthogonal, leaving along the longer axis; none when already straight. */
export function elbow(from: Pt, to: Pt): Pt | undefined {
  if (from.x === to.x || from.y === to.y) return undefined
  return Math.abs(to.x - from.x) >= Math.abs(to.y - from.y) ? { x: to.x, y: from.y } : { x: from.x, y: to.y }
}

const dist = (q: Pt, a: Pt, b: Pt) => Math.hypot(q.x - Math.max(Math.min(a.x, b.x), Math.min(q.x, Math.max(a.x, b.x))), q.y - Math.max(Math.min(a.y, b.y), Math.min(q.y, Math.max(a.y, b.y))))

/** Index k of the run of chain `f` (between f[k] and f[k+1]) nearest to `at`. */
export function nearestRun(f: Pt[], at: Pt): number {
  let k = 0
  for (let i = 1; i < f.length - 1; i++) if (dist(at, f[i]!, f[i + 1]!) < dist(at, f[k]!, f[k + 1]!)) k = i
  return k
}

/** The point on run k at the pointer's place along it, snapped by `snap`; the run's own coordinate is kept. */
export function pointOnRun(f: Pt[], k: number, at: Pt, snap: (v: number) => number): Pt {
  const a = f[k]!, b = f[k + 1]!
  return a.y === b.y ? { x: snap(at.x), y: a.y } : { x: a.x, y: snap(at.y) }
}
