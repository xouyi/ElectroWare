import { catalog } from '../catalog'
import type { SlotDef } from '../catalog'
import type { Project } from '../project'
import { buildNets } from './nets'
import type { Nets } from './nets'

/** A protected channel; the VRM's built-in ones have no fuse seat in a picture. */
type Seatless = Omit<SlotDef, 'x' | 'y'>

export interface Feed {
  /** The PD, or the MPM / VRM whose output channel this is. */
  sourceNodeId: string
  /** A VRM output gets a synthetic slot: `maxAmps` is its current limit, `amps` equals it. */
  slot: Seatless
  amps: number | undefined
  /** Nodes on the channel's positive net; WAGO junctions are passed through, not counted. */
  loadNodeIds: string[]
  /** Wires on the channel's positive net and on its own negative branch. */
  wireIds: string[]
}

// VRM output groups and their current limits (CTRE VRM User's Guide, section 1).
const VRM_LIMITS: Record<string, number> = { out_12v_2a: 2, out_12v_500ma: 0.5, out_5v_2a: 2, out_5v_500ma: 0.5 }

/**
 * One feed per PD channel that has at least one wire, then one per output channel of every MPM / VRM that is
 * itself the load of exactly one PD feed. An MPM or VRM not fed from the PD gives no feed, so its loads stay unfed.
 */
export function traceFeeds(p: Project, nets: Nets): Feed[] {
  // Inside the PD and MPM every negative terminal is one bus; split it to see each channel's own return wires.
  const branch = buildNets(p, d => d.role === 'pd' || d.role === 'sub_pd')
  const role = (id: string) => catalog[p.nodes.find(n => n.id === id)?.device ?? '']?.role
  const feeds: Feed[] = []
  const channels = (nodeId: string, slots: Seatless[], amps: (s: Seatless) => number | undefined) => {
    for (const slot of slots) {
      const posNet = nets.of([nodeId, `${slot.group}_pos`])
      const negNet = branch.of([nodeId, `${slot.group}_neg`])
      const wireIds = p.wires.filter(w => nets.of(w.from) === posNet || branch.of(w.from) === negNet).map(w => w.id)
      if (!wireIds.length) continue
      const loadNodeIds = [...new Set(nets.ports(posNet).map(r => r[0]))]
        .filter(id => id !== nodeId && role(id) !== 'junction')
      feeds.push({ sourceNodeId: nodeId, slot, amps: amps(slot), loadNodeIds, wireIds })
    }
  }
  for (const node of p.nodes) {
    const def = catalog[node.device]
    if (def?.role === 'pd') channels(node.id, def.slots ?? [], s => node.slots?.[s.id])
  }
  const pdFeeds = [...feeds]
  for (const node of p.nodes) {
    const def = catalog[node.device]
    if (!def || pdFeeds.filter(f => f.loadNodeIds.includes(node.id)).length !== 1) continue
    // The CANdle's 5VOUT feeds a strip: 6 A at most (CTRE CANdle User's Guide, section 1.4).
    if (def.id === 'candle') channels(node.id, [{ id: 'out_5v', group: 'out_5v', type: 'atm', maxAmps: 6, switched: false }], s => s.maxAmps)
    if (def.role === 'sub_pd') channels(node.id, def.slots ?? [], s => node.slots?.[s.id])
    if (def.role === 'regulator') {
      const slots = Object.entries(VRM_LIMITS).map(([group, maxAmps]): Seatless => ({ id: group, group, type: 'atm', maxAmps, switched: false }))
      channels(node.id, slots, s => s.maxAmps)
    }
  }
  return feeds
}
