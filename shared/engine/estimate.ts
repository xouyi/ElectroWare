// Battery sag and wire loss when every running motor pulls its supply (battery-side) current limit at the same time.
// Sources:
//   brownout 6.75 V, recovery 7.5 V   roboRIO 2.0 and Systemcore defaults, both can be changed in code:
//     https://docs.wpilib.org/en/stable/docs/software/roborio-info/roborio-brownouts.html
//     https://docs.wpilib.org/en/stable/docs/software/systemcore-info/systemcore-brownouts.html
//   battery 12 V, 20 mOhm             WPILib BatterySim defaults; a new FRC battery measures 11-12 mOhm:
//     https://github.wpilib.org/allwpilib/docs/2027/java/org/wpilib/simulation/BatterySim.html
//     https://www.chiefdelphi.com/uploads/default/original/3X/a/e/aebc0ed871745fcaf78df8f6a2bc12366c5f6dea.pdf
//   40 A when no limit is set         Phoenix 6 SupplyCurrentLowerLimit default:
//     https://api.ctr-electronics.com/phoenix6/latest/cpp/_current_limits_configs_8hpp_source.html
// Left out, as no maker figure covers them: breakers, crimps, connectors, splices, and the motor phase wires.
import { wireMm } from '../bom'
import { catalog } from '../catalog'
import type { BatteryModel, PortRef, Project, ProjectNode } from '../project'
import type { Pt } from '../route'
import { buildNets } from './nets'
import { traceFeeds } from './power'

export const BROWNOUT_VOLTS = 6.75
export const RECOVERY_VOLTS = 7.5
export const DEFAULT_LIMIT = 40
/** `otherAmps` (controller, radio, sensors) is this app's assumption, there to be edited. */
export const DEFAULT_BATTERY: BatteryModel = { volts: 12, milliohms: 20, otherAmps: 5 }

export interface MotorLoad {
  id: string
  /** Supply current limit used, whether set by the user or the default. */
  amps: number
  /** True when the user set the limit. */
  set: boolean
  idle: boolean
  /** Both leads reach a PD channel; a motor that is not fed draws nothing. */
  fed: boolean
  /** Lost in its own wires; 0 while it draws nothing. */
  dropVolts: number
  /** At its terminals; undefined without a battery path or a feed. */
  volts?: number
}

export interface WireLoss { id: string; amps: number; mm: number; drop: number }

export interface PowerEstimate {
  totalAmps: number
  /** At the battery terminals, and at the PD input, where the main wires are lost too. Undefined without a complete main path. */
  batteryVolts?: number
  pdVolts?: number
  /** `tight`: above the brownout voltage but below the one it recovers at. */
  verdict?: 'ok' | 'tight' | 'brownout'
  /** Total current that brings the PD down to the brownout voltage. */
  maxAmps?: number
  /** Highest whole-amp limit that keeps the PD out of brownout when every running motor has the same one. */
  safeLimit?: number
  motors: MotorLoad[]
  /** Wires that carry the estimated current, largest drop first. */
  wires: WireLoss[]
}

/** Solid copper at 20 °C: resistivity over the cross-section of the AWG definition. */
export const ohmsPerMetre = (awg: number) => 0.017241 / (Math.PI / 4 * (0.127 * 92 ** ((36 - awg) / 39)) ** 2)

/** Wires from `start` to the first pin `goal` accepts, through splices and the main breaker; undefined when there is no way. */
function wirePath(p: Project, start: PortRef, goal: (r: PortRef) => boolean): string[] | undefined {
  // shortcut: parallel wires (R618 allows one per terminal) are not shared out, the shortest path carries it all.
  const key = (r: PortRef) => r.join('\0')
  const seen = new Set([key(start)])
  const queue: { at: PortRef; wires: string[] }[] = [{ at: start, wires: [] }]
  for (const { at, wires } of queue) {
    if (goal(at)) return wires
    const go = (r: PortRef, path: string[]) => {
      if (seen.has(key(r))) return
      seen.add(key(r))
      queue.push({ at: r, wires: path })
    }
    const def = catalog[p.nodes.find(n => n.id === at[0])?.device ?? '']
    if (def?.role === 'junction' || def?.role === 'main_breaker') {
      for (const g of def.internal ?? []) if (g.includes(at[1])) for (const id of g) go([at[0], id], wires)
    }
    for (const w of p.wires) {
      if (key(w.from) === key(at)) go(w.to, [...wires, w.id])
      else if (key(w.to) === key(at)) go(w.from, [...wires, w.id])
    }
  }
  return undefined
}

export const isMotorLoad = (n: ProjectNode) => catalog[n.device]?.role === 'motor_controller'

export function estimatePower(p: Project, routes: ReadonlyMap<string, Pt[]>): PowerEstimate {
  const bat = p.battery ?? DEFAULT_BATTERY
  const mm = new Map(p.wires.map(w => [w.id, wireMm(p, w, routes)]))
  const ohms = new Map(p.wires.map(w => [w.id, ohmsPerMetre(w.awg) * mm.get(w.id)! / 1000]))
  const sum = (ids: string[]) => ids.reduce((s, id) => s + ohms.get(id)!, 0)
  const byRole = (role: string) => p.nodes.find(n => catalog[n.device]?.role === role)
  const pd = byRole('pd')
  const battery = byRole('battery')

  const feeds = traceFeeds(p, buildNets(p)).filter(f => f.sourceNodeId === pd?.id)
  const loads = p.nodes.filter(isMotorLoad).map((n) => {
    const pin = (kind: string) => catalog[n.device]!.ports.find(x => x.kind === kind)!.id
    const feed = feeds.find(f => f.loadNodeIds.includes(n.id))
    const pos = feed && wirePath(p, [n.id, pin('power_pos')], r => r[0] === pd!.id && r[1] === `${feed.slot.group}_pos`)
    const neg = pd && wirePath(p, [n.id, pin('power_neg')], r => r[0] === pd.id && r[1].endsWith('_neg'))
    const wires = pos && neg && [...pos, ...neg]
    const amps = n.supplyAmps ?? Math.min(DEFAULT_LIMIT, feed?.amps ?? DEFAULT_LIMIT)
    return { node: n, amps, wires, drawn: wires && !n.idle ? amps : 0 }
  })

  const totalAmps = loads.reduce((s, l) => s + l.drawn, bat.otherAmps)
  const mainPos = pd && battery && wirePath(p, [battery.id, 'pos'], r => r[0] === pd.id && r[1] === 'main_pos')
  const mainNeg = pd && battery && wirePath(p, [battery.id, 'neg'], r => r[0] === pd.id && r[1] === 'main_neg')
  const main = mainPos && mainNeg && [...mainPos, ...mainNeg]

  const current = new Map<string, number>()
  const carry = (ids: string[], amps: number) => ids.forEach(id => current.set(id, (current.get(id) ?? 0) + amps))
  if (main) carry(main, totalAmps)
  for (const l of loads) if (l.wires && l.drawn) carry(l.wires, l.drawn)
  const drop = (id: string) => (current.get(id) ?? 0) * ohms.get(id)!

  const floor = (v: number) => Math.max(0, v)
  const source = bat.milliohms / 1000
  const pdVolts = main && floor(bat.volts - totalAmps * (source + sum(main)))
  const maxAmps = main && floor((bat.volts - BROWNOUT_VOLTS) / (source + sum(main)))
  const running = loads.filter(l => l.wires && !l.node.idle).length
  return {
    totalAmps,
    batteryVolts: main && floor(bat.volts - totalAmps * source),
    pdVolts,
    verdict: pdVolts === undefined ? undefined : pdVolts < BROWNOUT_VOLTS ? 'brownout' : pdVolts < RECOVERY_VOLTS ? 'tight' : 'ok',
    maxAmps,
    safeLimit: maxAmps === undefined || !running ? undefined : floor(Math.floor((maxAmps - bat.otherAmps) / running)),
    motors: loads.map((l) => {
      const dropVolts = l.wires && l.drawn ? l.wires.reduce((s, id) => s + drop(id), 0) : 0
      return {
        id: l.node.id, amps: l.amps, set: l.node.supplyAmps !== undefined, idle: l.node.idle ?? false, fed: !!l.wires, dropVolts,
        volts: l.wires && pdVolts !== undefined ? floor(pdVolts - dropVolts) : undefined,
      }
    }),
    wires: [...current].filter(([, amps]) => amps > 0).map(([id, amps]) => ({ id, amps, mm: mm.get(id)!, drop: drop(id) })).sort((a, b) => b.drop - a.drop),
  }
}
