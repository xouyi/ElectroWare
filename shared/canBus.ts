// The "CAN" tab: each bus as a chain from its controller or CANivore. Buses and ID checks come from the CAN rules. Pure.
import { catalog } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { buses, canPairs, duplicateIds, hEdges, unsetIds } from './engine/rules/can'
import type { Ctx } from './engine/validate'
import { translator } from './i18n'
import type { Lang } from './i18n'
import type { Project } from './project'
import { partNames } from './sheets'
import { WIRE_COLORS } from './wire'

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
  /** `color`: wire colour of the bus's CAN H wires. */
  buses: { name: string; color: string; chain: CanBox[] }[]
  /** Parts with CAN pins that are on no bus. */
  off: { id: string; name: string }[]
  /** Duplicate and missing IDs, worded by the CAN rules. */
  problems: { message: string; nodeIds: string[] }[]
}

/**
 * CAN pairs are sold as a coloured CAN H wire with a green CAN L. Automatic CAN H colour per bus: the controller's buses
 * in pin order, then one per CANivore. S0-S4 walk the colour wheel from the usual yellow (orange, pink, purple, light blue); the neutrals follow.
 */
export const BUS_COLORS = ['yellow', 'orange', 'pink', 'purple', 'lightblue', 'brown', 'grey', 'white'] as const

export interface BusColor { root: string; h: string; name: string; color: string; wireIds: string[] }

/** Every CAN bus with the colour of its CAN H wires (the one picked on its root part, else automatic) and those wires. */
export function busColors(p: Project, nets = buildNets(p)): BusColor[] {
  const pairsOf = (device: string) => canPairs(catalog[device])
  const ctrl = Math.max(0, ...p.nodes.filter(n => catalog[n.device]?.role === 'controller').map(n => pairsOf(n.device).length))
  let bridges = 0
  return buses({ project: p, nets }).list.map((b) => {
    const root = p.nodes.find(n => n.id === b.root)!
    const auto = catalog[root.device]?.role === 'controller' ? pairsOf(root.device).findIndex(c => c.h === b.h) : ctrl + bridges++
    return {
      root: b.root, h: b.h, name: b.name, color: root.canColors?.[b.h] ?? BUS_COLORS[auto % BUS_COLORS.length]!,
      wireIds: p.wires.filter(w => nets.of(w.from) === b.hNet).map(w => w.id),
    }
  })
}

/** The colours offered for a wire: the CAN pair colours, yellow first, for a CAN H wire on a bus; every wire colour for any other. */
export const wireColorChoices = (p: Project, wireId: string): readonly (typeof WIRE_COLORS)[number][] =>
  busColors(p).some(b => b.wireIds.includes(wireId)) ? BUS_COLORS.map(id => WIRE_COLORS.find(c => c.id === id)!) : WIRE_COLORS

/** The project with every CAN H wire in its bus's colour; `p` itself when they already are. */
export function paintBuses(p: Project): Project {
  const paint = new Map(busColors(p).flatMap(b => b.wireIds.map(id => [id, b.color] as const)))
  const off = (w: Project['wires'][number]) => paint.has(w.id) && paint.get(w.id) !== w.color
  return p.wires.some(off) ? { ...p, wires: p.wires.map(w => (off(w) ? { ...w, color: paint.get(w.id)! } : w)) } : p
}

/** A colour picked on a CAN H wire is the colour of its whole bus, kept on the part the bus starts at; undefined for any other wire. */
export function recolorBus(p: Project, wireId: string, color: string): Project | undefined {
  const b = busColors(p).find(x => x.wireIds.includes(wireId))
  return b && paintBuses({ ...p, nodes: p.nodes.map(n => (n.id === b.root ? { ...n, canColors: { ...n.canColors, [b.h]: color } } : n)) })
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

  const colors = busColors(p, nets)
  const views = list.map((b, i) => {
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
    return { name: b.name, color: colors[i]!.color, chain }
  })

  const off = canNodes
    .filter(n => !['junction', 'controller'].includes(def(n.id).role ?? '') && !list.some(b => b.onNet(n.id)))
    .map(n => ({ id: n.id, name: names.get(n.id)! }))
  return { buses: views, off, problems: [...duplicates, ...unset].map(f => ({ message: f.message, nodeIds: f.nodeIds })) }
}
