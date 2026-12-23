// What stays at full strength while some parts are isolated (the rest of the canvas is dimmed). A view only.
import { connected } from './connected'
import type { Project } from './project'

/** The parts, every wire with an end on them and the parts at the other ends, on through splice connectors. */
export function isolated(p: Project, ids: Iterable<string>): { nodes: Set<string>; wires: Set<string> } {
  const nodes = new Set<string>(), wires = new Set<string>()
  for (const id of ids) {
    const c = connected(p, id)
    nodes.add(id)
    for (const n of c.nodes) nodes.add(n)
    for (const w of c.wires) wires.add(w)
  }
  return { nodes, wires }
}
