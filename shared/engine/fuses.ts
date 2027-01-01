// Recommended fuses for wired, still-empty channels, chosen by the same rule data validation uses.
import { catalog } from '../catalog'
import type { Project } from '../project'
import { buildNets } from './nets'
import { traceFeeds } from './power'
import { LOAD_AMPS, minAwgFor } from './rules/power'

/** Ratings offered per slot type: ATO slots take breakers, ATM slots blade fuses. */
export const FUSE_OPTIONS = { ato: [5, 10, 20, 30, 40], atm: [5, 10, 15, 20] } as const

/**
 * Fills every wired PD / MPM channel that has no fuse with the largest offered rating the rules accept: within the
 * slot's maximum and the load's own limit (LOAD_AMPS), thin enough for every wire on it (R622) and for any splice on
 * it. A fuse the user set is never changed; a channel nothing fits stays empty. Returns `p` itself when nothing changes.
 */
export function suggestFuses(p: Project): Project {
  const role = (id: string) => catalog[p.nodes.find(n => n.id === id)?.device ?? '']?.role
  const picks = new Map<string, Record<string, number>>()
  for (const f of traceFeeds(p, buildNets(p))) {
    const src = role(f.sourceNodeId)
    if (f.amps !== undefined || (src !== 'pd' && src !== 'sub_pd')) continue
    const wires = p.wires.filter(w => f.wireIds.includes(w.id))
    const parts = [...new Set(wires.flatMap(w => [w.from[0], w.to[0]]))]
    const cap = Math.min(f.slot.maxAmps, ...f.loadNodeIds.map(id => LOAD_AMPS[role(id)!] ?? Infinity),
      ...parts.map(id => catalog[p.nodes.find(n => n.id === id)!.device]?.maxAmps ?? Infinity))
    const amps = [...FUSE_OPTIONS[f.slot.type]].reverse().find(a => a <= cap && wires.every(w => w.awg <= minAwgFor(f.slot.type, a)))
    if (amps === undefined) continue
    picks.set(f.sourceNodeId, { ...picks.get(f.sourceNodeId), [f.slot.id]: amps })
  }
  if (!picks.size) return p
  return { ...p, nodes: p.nodes.map(n => (picks.has(n.id) ? { ...n, slots: { ...n.slots, ...picks.get(n.id) } } : n)) }
}
