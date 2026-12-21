import { catalog } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import type { Project } from './project'

export interface Bom {
  parts: { name: string; count: number }[]
  channels: { channel: string; type: 'ato' | 'atm'; amps: number | undefined; load: string; awg: number | undefined }[]
  canDevices: { name: string; canId: number | undefined }[]
}

/** Bill of materials, PD channel table and CAN id list for the print sheet. */
export function buildBom(p: Project): Bom {
  const counts = new Map<string, number>()
  const canDevices: Bom['canDevices'] = []
  for (const n of p.nodes) {
    const def = catalog[n.device]
    if (!def) continue
    counts.set(def.name, (counts.get(def.name) ?? 0) + 1)
    if (def.role !== 'junction' && def.role !== 'terminator' && def.ports.some(x => x.kind === 'can_h' || x.kind === 'can_l')) {
      canDevices.push({ name: def.name, canId: n.canId })
    }
  }
  const awgOf = new Map(p.wires.map(w => [w.id, w.awg]))
  const isPd = (id: string) => catalog[p.nodes.find(n => n.id === id)?.device ?? '']?.role === 'pd'
  const channels = traceFeeds(p, buildNets(p)).filter(f => isPd(f.sourceNodeId)).map((f) => {
    const awgs = f.wireIds.map(id => awgOf.get(id)).filter((a): a is number => a !== undefined)
    return {
      channel: f.slot.id,
      type: f.slot.type,
      amps: f.amps,
      load: f.loadNodeIds.map((id) => {
        const n = p.nodes.find(x => x.id === id)!
        return n.label ?? catalog[n.device]!.name
      }).join(', '),
      awg: awgs.length ? Math.max(...awgs) : undefined,
    }
  })
  return { parts: [...counts].map(([name, count]) => ({ name, count })), channels, canDevices }
}
