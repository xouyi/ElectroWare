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

/**
 * A complete swerve chassis to start from: four modules (drive Kraken, steer Kraken, CANcoder) at the corners, one
 * roboRIO CAN chain through every module, the Pigeon and the PDH (terminated). The VRM (PDH 20A, R621) feeds the
 * CANcoders, two per 12V output; the Pigeon has its own 10A low-current channel; the encoder sits on DIO 0.
 */
export function swerveRobot(): Project {
  const modules = [
    { key: 'fl', name: 'Ön Sol', x: 0, y: 0, rotation: 0, id: 10, ch: ['ch10', 'ch11'] },
    { key: 'fr', name: 'Ön Sağ', x: 112, y: 0, rotation: 180, id: 20, ch: ['ch09', 'ch08'] },
    { key: 'br', name: 'Arka Sağ', x: 112, y: 72, rotation: 180, id: 30, ch: ['ch01', 'ch00'] },
    { key: 'bl', name: 'Arka Sol', x: 0, y: 72, rotation: 0, id: 40, ch: ['ch18', 'ch19'] },
  ] as const
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
    ({ id, device, x, y, rotation: 0, ...extra })
  const amps: Record<string, number> = { ch07: 20, ch20: 10, ch21: 10, ch22: 10 }
  for (const m of modules) for (const c of m.ch) amps[c] = 40
  let p: Project = {
    ...emptyProject(),
    name: 'Swerve şasi',
    nodes: [
      node('bat', 'battery', 0, 38, { label: 'Akü' }),
      node('brk', 'main_breaker', 30, 38, { label: 'Ana şalter' }),
      node('pdh', 'pdh', 64, 30, { termination: true, canId: 1, slots: amps }),
      node('rio', 'roborio', 40, 0),
      node('radio', 'radio', 64, 2),
      node('rsl', 'rsl', 64, 12),
      node('vrm', 'vrm', 90, 6),
      node('enc', 'through_bore_encoder', 28, 6, { label: 'Yardımcı Enkoder' }),
      node('pg', 'pigeon2', 90, 40, { canId: 50, label: 'Jiroskop' }),
      ...modules.flatMap((m) => {
        const r = { rotation: m.rotation } as Partial<ProjectNode>
        const cx = m.rotation ? m.x : m.x + 18
        return [
          node(`${m.key}_drive`, 'kraken_x60', m.x + (m.rotation ? 6 : 0), m.y, { ...r, canId: m.id + 1, label: `${m.name} Sürüş` }),
          node(`${m.key}_steer`, 'kraken_x60', m.x + (m.rotation ? 6 : 0), m.y + 11, { ...r, canId: m.id + 2, label: `${m.name} Dönüş` }),
          node(`${m.key}_cc`, 'cancoder', cx, m.y + 8, { canId: m.id + 3, label: `${m.name} Enkoder` }),
        ]
      }),
    ],
  }
  const wire = (a: PortRef, b: PortRef, paired = false, awg?: number) => {
    const n = p.wires.length
    p = addWire(p, a, b, paired)
    if (awg) p = { ...p, wires: p.wires.map((w, i) => (i >= n ? { ...w, awg } : w)) }
  }
  wire(['bat', 'pos'], ['brk', 'batt'])
  wire(['brk', 'aux'], ['pdh', 'main_pos'])
  wire(['bat', 'neg'], ['pdh', 'main_neg'])
  wire(['pdh', 'ch20_pos'], ['rio', 'pos'], true)
  wire(['pdh', 'ch21_pos'], ['radio', 'pos'], true)
  wire(['pdh', 'ch22_pos'], ['pg', 'pos'], true, 22)
  // R622: 18 AWG between the PD and a VRM; 22 AWG on the VRM 2A outputs (the 500mA ones need only 28).
  wire(['pdh', 'ch07_pos'], ['vrm', 'pos'], true, 18)
  wire(['vrm', 'out_12v_2a_pos'], ['fl_cc', 'pos'], true, 22)
  wire(['vrm', 'out_12v_2a_pos'], ['fr_cc', 'pos'], true, 22)
  wire(['vrm', 'out_12v_500ma_pos'], ['bl_cc', 'pos'], true, 22)
  wire(['vrm', 'out_12v_500ma_pos'], ['br_cc', 'pos'], true, 22)
  for (const m of modules) {
    wire(['pdh', `${m.ch[0]}_pos`], [`${m.key}_drive`, 'pos'], true)
    wire(['pdh', `${m.ch[1]}_pos`], [`${m.key}_steer`, 'pos'], true)
  }
  wire(['rio', 'ethernet'], ['radio', 'rio'])
  wire(['rio', 'rsl_s'], ['rsl', 'lb'])
  wire(['rio', 'rsl_gnd'], ['rsl', 'n'])
  wire(['rsl', 'la'], ['rsl', 'lb'])
  wire(['enc', 'abs'], ['rio', 'dio0'])
  // CAN chain: roboRIO -> each module (drive, steer, CANcoder) -> Pigeon -> PDH (terminated).
  let prev: PortRef[] = [['rio', 'can_h'], ['rio', 'can_l']]
  const hop = (id: string, inH: string, inL: string, outH = inH, outL = inL) => {
    wire(prev[0]!, [id, inH])
    wire(prev[1]!, [id, inL])
    prev = [[id, outH], [id, outL]]
  }
  for (const m of modules) {
    hop(`${m.key}_drive`, 'can_h', 'can_l')
    hop(`${m.key}_steer`, 'can_h', 'can_l')
    hop(`${m.key}_cc`, 'can_h_1', 'can_l_1', 'can_h_2', 'can_l_2')
  }
  hop('pg', 'can_h_1', 'can_l_1', 'can_h_2', 'can_l_2')
  hop('pdh', 'can_h_1', 'can_l_1')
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
