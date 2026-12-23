// What a part is wired to, for showing it when the part is selected.
import { catalog } from './catalog'
import type { Project } from './project'

/**
 * The wires on part `id` and the parts at their other ends. A splice connector is wiring, so the walk goes on through
 * it (the connector and its wires are included); any other part ends it.
 */
export function connected(p: Project, id: string): { nodes: Set<string>; wires: Set<string> } {
  const device = new Map(p.nodes.map(n => [n.id, n.device]))
  const nodes = new Set<string>(), wires = new Set<string>()
  const todo = [id]
  for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
    for (const w of p.wires) {
      if (w.from[0] !== at && w.to[0] !== at) continue
      wires.add(w.id)
      const other = w.from[0] === at ? w.to[0] : w.from[0]
      if (other === id || nodes.has(other)) continue
      nodes.add(other)
      if (catalog[device.get(other)!]?.role === 'junction') todo.push(other)
    }
  }
  return { nodes, wires }
}
