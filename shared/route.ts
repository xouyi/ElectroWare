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
