// What stays at full strength while some parts are isolated (the rest of the canvas is dimmed). A view only.
import { catalog } from './catalog'
import { connected } from './connected'
import { nodesInZone, notesInZone } from './project'
import type { Project } from './project'

/**
 * The parts, every wire with an end on them and the parts at the other ends, on through splice connectors. A zone
 * holding one of the given parts stays bright too, with the notes in it.
 */
export function isolated(p: Project, ids: Iterable<string>): { nodes: Set<string>; wires: Set<string>; zones: Set<string>; notes: Set<string> } {
  const nodes = new Set<string>(), wires = new Set<string>(), zones = new Set<string>(), notes = new Set<string>()
  const picked = new Set(ids)
  for (const z of p.zones ?? []) {
    if (!nodesInZone(p, z.id).some(id => picked.has(id))) continue
    zones.add(z.id)
    for (const n of notesInZone(p, z.id)) notes.add(n)
  }
  for (const id of picked) {
    const c = connected(p, id)
    nodes.add(id)
    for (const n of c.nodes) nodes.add(n)
    for (const w of c.wires) wires.add(w)
  }
  return { nodes, wires, zones, notes }
}

/**
 * The isolated set after the parts changed: deleted ones leave it, new ones join (they are the user's own work, not to
 * be dimmed), except splice connectors, which the walk reaches by their wires. Undefined when nothing of it is left:
 * another project took its place.
 */
export function followParts(set: ReadonlySet<string>, before: Project['nodes'], after: Project['nodes']): Set<string> | undefined {
  const left = after.filter(n => set.has(n.id))
  if (!left.length) return undefined
  const old = new Set(before.map(n => n.id))
  const added = after.filter(n => !old.has(n.id) && catalog[n.device]?.role !== 'junction')
  return new Set([...left, ...added].map(n => n.id))
}
