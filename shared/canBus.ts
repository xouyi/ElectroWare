// The "CAN" tab: each bus as a chain from its controller or CANivore. Buses and ID checks come from the CAN rules. Pure.
import { catalog } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { buses, duplicateIds, hEdges, unsetIds } from './engine/rules/can'
import type { Ctx } from './engine/validate'
import { translator } from './i18n'
import type { Lang } from './i18n'
import type { Project } from './project'
import { partNames } from './sheets'

export interface CanBox {
  id: string
  name: string
  canId: number | undefined
  /** Has a termination resistor: the terminator part, a built-in one, or a switch that is on. */
  terminated: boolean
  /** An end of the chain without one. */
  open: boolean
  missingId: boolean
  duplicateId: boolean
  /** Chains leaving the trunk at this device. */
  branches: CanBox[][]
}

export interface CanView {
  buses: { name: string; chain: CanBox[] }[]
  /** Parts with CAN pins that are on no bus. */
  off: { id: string; name: string }[]
  /** Duplicate and missing IDs, worded by the CAN rules. */
  problems: { message: string; nodeIds: string[] }[]
}

export function canBuses(p: Project, lang: Lang = 'tr'): CanView {
  const nets = buildNets(p)
  const ctx: Ctx = { project: p, nets, feeds: traceFeeds(p, nets), L: translator(lang) }
  const names = partNames(p)
  const node = (id: string) => p.nodes.find(n => n.id === id)!
  const def = (id: string) => catalog[node(id).device]!
  const { list, canNodes } = buses(ctx)
  const duplicates = duplicateIds(ctx), unset = unsetIds(ctx)
  const duplicate = new Set(duplicates.flatMap(f => f.nodeIds)), missing = new Set(unset.flatMap(f => f.nodeIds))
  const terminated = (id: string) => def(id).canTermination === 'fixed' || (def(id).canTermination === 'switch' && node(id).termination === true)

  const views = list.map((b) => {
    const edges = hEdges(ctx, b.hNet)
    // Splices and parts with only one CAN line on this bus are passed through, not drawn.
    const boxed = (id: string) => def(id).role !== 'junction' && b.onNet(id)
    const seen = new Set([b.root])
    const next = (id: string): string[] => [...(edges.get(id) ?? [])].flatMap((n) => {
      if (seen.has(n)) return []
      seen.add(n)
      return boxed(n) ? [n] : next(n)
    })
    const size = (c: CanBox[]): number => c.reduce((s, x) => s + 1 + x.branches.reduce((t, y) => t + size(y), 0), 0)
    const ends = (c: CanBox[]): boolean => c.some(x => x.terminated || x.branches.some(ends))
    const walk = (id: string): CanBox[] => {
      // The trunk goes on towards a terminator, else along the longest arm; the others are branches of this device.
      const arms = next(id).map(walk).sort((x, y) => Number(ends(y)) - Number(ends(x)) || size(y) - size(x))
      const box: CanBox = { id, name: names.get(id)!, canId: node(id).canId, terminated: terminated(id), open: false, missingId: missing.has(id), duplicateId: duplicate.has(id), branches: arms.slice(1) }
      return [box, ...(arms[0] ?? [])]
    }
    const chain = walk(b.root)
    const first = chain[0]!, last = chain.at(-1)!
    if (!last.terminated) last.open = true
    // A root with two arms sits mid-chain: it is not an end.
    if (!first.terminated && !first.branches.length) first.open = true
    return { name: b.name, chain }
  })

  const off = canNodes
    .filter(n => !['junction', 'controller'].includes(def(n.id).role ?? '') && !list.some(b => b.onNet(n.id)))
    .map(n => ({ id: n.id, name: names.get(n.id)! }))
  return { buses: views, off, problems: [...duplicates, ...unset].map(f => ({ message: f.message, nodeIds: f.nodeIds })) }
}
