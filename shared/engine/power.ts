import { catalog } from '../catalog'
import type { SlotDef } from '../catalog'
import type { Project } from '../project'
import { buildNets } from './nets'
import type { Nets } from './nets'

export interface Feed {
  pdNodeId: string
  slot: SlotDef
  amps: number | undefined
  /** Nodes on the channel's positive net; WAGO junctions are passed through, not counted. */
  loadNodeIds: string[]
  /** Wires on the channel's positive net and on its own negative branch. */
  wireIds: string[]
}

/** One feed per PD channel that has at least one wire. */
export function traceFeeds(p: Project, nets: Nets): Feed[] {
  // Inside the PD every negative terminal is one bus; split it to see each channel's own return wires.
  const branch = buildNets(p, d => d.role === 'pd')
  const role = (id: string) => catalog[p.nodes.find(n => n.id === id)?.device ?? '']?.role
  const feeds: Feed[] = []
  for (const node of p.nodes) {
    const def = catalog[node.device]
    if (def?.role !== 'pd') continue
    for (const slot of def.slots ?? []) {
      const posNet = nets.of([node.id, `${slot.group}_pos`])
      const negNet = branch.of([node.id, `${slot.group}_neg`])
      const wireIds = p.wires.filter(w => nets.of(w.from) === posNet || branch.of(w.from) === negNet).map(w => w.id)
      if (!wireIds.length) continue
      const loadNodeIds = [...new Set(nets.ports(posNet).map(r => r[0]))]
        .filter(id => id !== node.id && role(id) !== 'junction')
      feeds.push({ pdNodeId: node.id, slot, amps: node.slots?.[slot.id], loadNodeIds, wireIds })
    }
  }
  return feeds
}
