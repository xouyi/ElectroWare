// The "power" table: what each fed channel is protected by and what is known to be drawn from it. Pure.
import { catalog } from './catalog'
import { buildNets } from './engine/nets'
import { traceFeeds } from './engine/power'
import { LED_AMPS, LOAD_AMPS } from './engine/rules/power'
import type { Lang } from './i18n'
import { DEFAULT_LEDS } from './project'
import type { Project, ProjectNode } from './project'
import { channelName } from './registry'
import { partNames } from './sheets'

/** Rating of the only main breaker in the catalog (R609). */
export const MAIN_BREAKER_AMPS = 120

export interface BudgetRow {
  sourceId: string
  source: string
  channel: string
  type: 'ato' | 'atm'
  /** Breaker, fuse or the output's current limit; undefined for an empty slot. */
  amps: number | undefined
  /** Thinnest wire on the channel. */
  awg: number | undefined
  loads: { id: string; name: string }[]
  /** A motor or its controller: the draw is whatever the breaker lets through. */
  limited: boolean
  /** Sum of the known steady draws; undefined when none is known. */
  draw: number | undefined
  /** Some part on the channel has no known draw, so `draw` is not the whole of it. */
  partial: boolean
  /** `draw` holds a protection the rules ask for (LOAD_AMPS): an upper bound, not a measurement. */
  upper: boolean
  flags: ('over' | 'nofuse' | 'controllers')[]
}

export interface Budget {
  rows: BudgetRow[]
  /** Sum of the breakers on channels with a motor or motor controller. */
  motorAmps: number
  knownDraw: number
}

const tenths = (n: number) => Math.round(n * 100) / 100

function steady(n: ProjectNode): { amps: number; upper: boolean } | undefined {
  const def = catalog[n.device]!
  if (n.device === 'led_strip') return { amps: Math.round((n.leds ?? DEFAULT_LEDS) * LED_AMPS * 10) / 10, upper: false }
  if (def.draw !== undefined) return { amps: def.draw, upper: false }
  // A VRM's 20 A is the most its breaker may be (R621), not something it draws.
  const limit = def.role === 'regulator' ? undefined : def.role && LOAD_AMPS[def.role]
  return limit === undefined ? undefined : { amps: limit, upper: true }
}

export function budget(p: Project, lang: Lang = 'tr'): Budget {
  const names = partNames(p)
  const node = (id: string) => p.nodes.find(n => n.id === id)!
  const role = (id: string) => catalog[node(id).device]!.role
  const rows = traceFeeds(p, buildNets(p)).map((f): BudgetRow => {
    const awgs = p.wires.filter(w => f.wireIds.includes(w.id)).map(w => w.awg)
    const limited = f.loadNodeIds.some(id => role(id) === 'motor' || role(id) === 'motor_controller')
    const known = limited ? [] : f.loadNodeIds.map(id => steady(node(id)))
    const some = known.filter(k => k !== undefined)
    const draw = some.length ? tenths(some.reduce((s, k) => s + k.amps, 0)) : undefined
    const flags: BudgetRow['flags'] = []
    if (f.amps === undefined) flags.push('nofuse')
    else if (draw !== undefined && draw > f.amps) flags.push('over')
    if (f.loadNodeIds.filter(id => role(id) === 'motor_controller').length > 1) flags.push('controllers')
    return {
      sourceId: f.sourceNodeId,
      source: names.get(f.sourceNodeId)!,
      channel: channelName(f.slot.group),
      type: f.slot.type,
      amps: f.amps,
      awg: awgs.length ? Math.max(...awgs) : undefined,
      loads: f.loadNodeIds.map(id => ({ id, name: names.get(id)! })),
      limited,
      draw,
      partial: some.length < known.length,
      upper: some.some(k => k.upper),
      flags,
    }
  }).sort((a, b) => a.source.localeCompare(b.source, lang, { numeric: true }) || a.channel.localeCompare(b.channel, lang, { numeric: true }))
  return {
    rows,
    motorAmps: rows.filter(r => r.limited).reduce((s, r) => s + (r.amps ?? 0), 0),
    knownDraw: tenths(rows.reduce((s, r) => s + (r.draw ?? 0), 0)),
  }
}
