import { addWire, emptyProject } from '../project'
import type { PortRef, Project, ProjectNode, Wire } from '../project'

const same = (a: PortRef, b: PortRef) => a[0] === b[0] && a[1] === b[1]
const matches = (w: Wire, a: PortRef, b: PortRef) => (same(w.from, a) && same(w.to, b)) || (same(w.from, b) && same(w.to, a))

/** A complete, legal robot: battery, main breaker, PDH, roboRIO, radio, RSL, Kraken X60, SPARK MAX + NEO, CAN chain. */
export function referenceRobot(): Project {
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
    ({ id, device, x, y, rotation: 0, ...extra })
  let p: Project = {
    ...emptyProject(),
    name: 'Referans robot',
    nodes: [
      node('bat', 'battery', 0, 40),
      node('brk', 'main_breaker', 30, 40),
      node('pdh', 'pdh', 50, 10, { termination: true, canId: 1, slots: { ch00: 40, ch01: 40, ch20: 10, ch21: 10 } }),
      node('rio', 'roborio', 10, 0),
      node('radio', 'radio', 10, 22),
      node('rsl', 'rsl', 0, 22),
      node('kr1', 'kraken_x60', 70, 0, { canId: 10 }),
      node('sm1', 'spark_max', 70, 14, { canId: 11 }),
      node('neo1', 'neo', 84, 12),
      // The Kraken has one CAN pair, so it joins the chain through a splice per line.
      node('wh', 'wago', 66, 30),
      node('wl', 'wago', 69, 30),
    ],
  }
  const wire = (a: PortRef, b: PortRef, paired = false) => { p = addWire(p, a, b, paired) }
  wire(['bat', 'pos'], ['brk', 'batt'])
  wire(['brk', 'aux'], ['pdh', 'main_pos'])
  wire(['bat', 'neg'], ['pdh', 'main_neg'])
  wire(['pdh', 'ch20_pos'], ['rio', 'pos'], true)
  wire(['pdh', 'ch21_pos'], ['radio', 'pos'], true)
  wire(['pdh', 'ch00_pos'], ['kr1', 'pos'], true)
  wire(['pdh', 'ch01_pos'], ['sm1', 'pos'], true)
  wire(['rio', 'ethernet'], ['radio', 'rio'])
  wire(['rio', 'rsl_s'], ['rsl', 'lb'])
  wire(['rio', 'rsl_gnd'], ['rsl', 'n'])
  wire(['rsl', 'la'], ['rsl', 'lb'])
  for (const ph of ['a', 'b', 'c']) wire(['sm1', ph], ['neo1', ph])
  // CAN chain: roboRIO -> Kraken (splice) -> SPARK MAX -> PDH (terminated).
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) {
    wire(['rio', `can_${s}`], [w, 'p1'])
    wire([w, 'p2'], ['kr1', `can_${s}`])
    wire([w, 'p3'], ['sm1', `can_${s}_1`])
    wire(['sm1', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  return p
}

/** Installs (`amps`) or removes (`undefined`) the fuse in a PD slot. */
export function setSlot(p: Project, nodeId: string, slotId: string, amps: number | undefined): Project {
  return {
    ...p,
    nodes: p.nodes.map((n) => {
      if (n.id !== nodeId) return n
      const { [slotId]: _, ...rest } = n.slots ?? {}
      return { ...n, slots: amps === undefined ? rest : { ...rest, [slotId]: amps } }
    }),
  }
}

export function dropWire(p: Project, from: PortRef, to: PortRef): Project {
  return { ...p, wires: p.wires.filter(w => !matches(w, from, to)) }
}

export function setWire(p: Project, from: PortRef, to: PortRef, patch: Partial<Omit<Wire, 'id' | 'from' | 'to'>>): Project {
  return { ...p, wires: p.wires.map(w => (matches(w, from, to) ? { ...w, ...patch } : w)) }
}
