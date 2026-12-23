// What a move does to the drawn wires: a move of parts (one, a selection or a zone) must not re-lay out the diagram.
import type { Wire } from './project'
import { crosses } from './route'
import type { Box, Pt } from './route'

export type BoxOf = Box & { id: string }

/** The route moved rigidly when both of its pins moved by the same step (itself when neither moved). */
export function carried(r: Pt[] | undefined, s: Pt, t: Pt): Pt[] | undefined {
  if (!r) return undefined
  const dx = s.x - r[0]!.x, dy = s.y - r[0]!.y, end = r.at(-1)!
  if (Math.abs(t.x - end.x - dx) > 0.5 || Math.abs(t.y - end.y - dy) > 0.5) return undefined
  return dx || dy ? r.map(p => ({ x: p.x + dx, y: p.y + dy })) : r
}

/** How far hand corners travel while a drag is under way: the step both end parts have left their saved place by. */
export function dragOffset(s: Pt, from: Pt | undefined, t: Pt, to: Pt | undefined): Pt {
  const dx = s.x - (from?.x ?? s.x), dy = s.y - (from?.y ?? s.y)
  return dx === t.x - (to?.x ?? t.x) && dy === t.y - (to?.y ?? t.y) ? { x: dx, y: dy } : { x: 0, y: 0 }
}

/**
 * The wires to route again after `before` became `after`, or null when more than a move happened (full layout).
 * Redrawn: wires to a moved part, and automatic wires now running through a body. Wires between parts that moved
 * together keep their shape, their corners (cells of `cell` px) having travelled with them.
 */
export function moveHits(oldWires: Wire[], wires: Wire[], before: BoxOf[], after: BoxOf[], routes: Map<string, Pt[]>, cell: number): Set<string> | null {
  if (before.length !== after.length || oldWires.length !== wires.length) return null
  const was = new Map(before.map(b => [b.id, b]))
  const step = new Map<string, string>()
  const turned = new Set<string>()
  for (const b of after) {
    const a = was.get(b.id)
    if (!a) return null
    if (a.w !== b.w || a.h !== b.h) turned.add(b.id)
    if (a.x !== b.x || a.y !== b.y || turned.has(b.id)) step.set(b.id, `${b.x - a.x},${b.y - a.y}`)
  }
  const hit = new Set<string>()
  for (const [i, w] of wires.entries()) {
    const old = oldWires[i]!, a = step.get(w.from[0]), b = step.get(w.to[0])
    const rigid = !!a && a === b && !turned.has(w.from[0]) && !turned.has(w.to[0])
    if (w !== old) {
      const [dx, dy] = rigid ? a.split(',').map(v => Number(v) / cell) : [0, 0]
      const shifted = { ...old, waypoints: old.waypoints.map(([x, y]) => [x + dx!, y + dy!]) }
      if (!rigid || JSON.stringify(w) !== JSON.stringify(shifted)) return null
    }
    const inTheWay = (boxes: BoxOf[]) => !w.waypoints.length
      && boxes.some(box => box.id !== w.from[0] && box.id !== w.to[0] && crosses(routes.get(w.id) ?? [], box))
    if (rigid ? inTheWay(after.filter(box => !step.has(box.id))) : a || b || inTheWay(after.filter(box => step.has(box.id)))) hit.add(w.id)
  }
  return hit
}
