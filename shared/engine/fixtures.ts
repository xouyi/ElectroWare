import { catalog } from '../catalog'
import { addWire, emptyProject, portPosition } from '../project'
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
      // The Kraken joins the chain through a splice per line, so the reference keeps a legal WAGO stub.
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
    wire([w, 'p2'], ['kr1', `can_${s}_1`])
    wire([w, 'p3'], ['sm1', `can_${s}_1`])
    wire(['sm1', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  return p
}

/**
 * A complete swerve chassis to start from: four modules (drive Kraken, steer Kraken, CANcoder) at the corners, one
 * roboRIO CAN chain through every module, the Pigeon and the PDH (terminated). The VRM (PDH 20A, R621) feeds the
 * CANcoders, two per 12V output; the Pigeon has its own 10A low-current channel; the encoder sits on DIO 0.
 * Every wire has explicit waypoints (grid cells) so each run keeps its own lane; where a lane starts straight out of a
 * pin, its waypoint is read from that pin so the drawing follows recalibrated pins.
 */
export function swerveRobot(): Project {
  type Pt = [number, number]
  type Frame = (x: number, y: number) => Pt
  // A left module is laid out in a local frame; a right one is the same layout turned 180 degrees about (70, 43).
  const left = (oy: number): Frame => (x, y) => [x, oy + y]
  const right = (oy: number): Frame => (x, y) => [140 - x, 86 - oy - y]
  const modules = [
    { key: 'fl', name: 'Ön Sol', f: left(6), turned: false, id: 10 },
    { key: 'bl', name: 'Arka Sol', f: left(52), turned: false, id: 40 },
    { key: 'br', name: 'Arka Sağ', f: right(6), turned: true, id: 30 },
    { key: 'fr', name: 'Ön Sağ', f: right(52), turned: true, id: 20 },
  ] as const
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
    ({ id, device, x, y, rotation: 0, ...extra })
  /** A device of `w` x `h` cells at local (x, y), placed through frame `f`. */
  const place = (f: Frame, id: string, device: string, x: number, y: number, w: number, h: number, turned: boolean, extra: Partial<ProjectNode>) => {
    const [a, b] = f(x, y), [c, d] = f(x + w, y + h)
    return node(id, device, Math.min(a, c), Math.min(b, d), { ...extra, rotation: turned ? 180 : 0 })
  }
  // In each module the upper Kraken drives; in a turned module the chain enters the lower one first.
  const krakens = (m: (typeof modules)[number]) => (m.turned ? [`${m.key}_steer`, `${m.key}_drive`] : [`${m.key}_drive`, `${m.key}_steer`]) as [string, string]
  const amps: Record<string, number> = { ch09: 20, ch20: 10, ch21: 10, ch22: 10 }
  for (const c of ['ch00', 'ch01', 'ch07', 'ch08', 'ch10', 'ch11', 'ch18', 'ch19']) amps[c] = 40
  let p: Project = {
    ...emptyProject(),
    name: 'Swerve şasi',
    nodes: [
      node('pdh', 'pdh', 63, 30, { rotation: 180, termination: true, canId: 1, slots: amps }),
      node('bat', 'battery', 34, 0, { label: 'Akü' }),
      node('brk', 'main_breaker', 59, 12, { label: 'Ana şalter' }),
      node('rio', 'roborio', 24, -22),
      node('radio', 'radio', 46, -12, { rotation: 180 }),
      node('rsl', 'rsl', 2, -4),
      node('enc', 'through_bore_encoder', 2, -16, { label: 'Yardımcı Enkoder' }),
      node('vrm', 'vrm', 66, 63, { rotation: 270 }),
      node('pg', 'pigeon2', 100, -4, { rotation: 180, canId: 50, label: 'Jiroskop' }),
      ...modules.flatMap((m) => {
        const [first, second] = krakens(m)
        const kraken = (id: string, y: number) => place(m.f, id, 'kraken_x60', 0, y, 14, 8, m.turned,
          { canId: m.id + (id.endsWith('drive') ? 1 : 2), label: `${m.name} ${id.endsWith('drive') ? 'Sürüş' : 'Dönüş'}` })
        return [
          kraken(first, 0),
          kraken(second, 12),
          place(m.f, `${m.key}_cc`, 'cancoder', 17, 22, 4, 3, m.turned, { canId: m.id + 3, label: `${m.name} Enkoder` }),
        ]
      }),
    ],
  }
  /** Canvas cell of a pin. */
  const pin = (id: string, port: string): Pt => {
    const n = p.nodes.find(x => x.id === id)!
    const q = portPosition(n, catalog[n.device]!, port)
    return [q.x, q.y]
  }
  const link = (a: PortRef, b: PortRef, waypoints: Pt[], awg?: number) => {
    const n = p.wires.length
    p = addWire(p, a, b, false)
    if (p.wires.length === n) throw new Error(`swerveRobot: ${a.join('.')} -> ${b.join('.')} refused`)
    p = { ...p, wires: p.wires.map((w, i) => (i === n ? { ...w, waypoints, ...(awg ? { awg } : {}) } : w)) }
  }

  // Main power: battery -> breaker -> PDH, battery negative straight to the PDH.
  link(['bat', 'pos'], ['brk', 'batt'], [[61, 11], [pin('brk', 'batt')[0], 11]])
  link(['brk', 'aux'], ['pdh', 'main_pos'], [[pin('brk', 'aux')[0], 26]])
  link(['bat', 'neg'], ['pdh', 'main_neg'], [[58, 27]])

  // Module power: a PDH side's lanes turn toward their Kraken in nested columns, so no two lanes cross.
  const feed = (key: string, ports: string[], cols: number[]) => {
    const m = modules.find(x => x.key === key)!
    const [first, second] = krakens(m)
    const targets: PortRef[] = m.turned
      ? [[first, 'pos'], [first, 'neg'], [second, 'pos'], [second, 'neg']]
      : [[first, 'neg'], [first, 'pos'], [second, 'neg'], [second, 'pos']]
    ports.forEach((port, i) => link(['pdh', port], targets[i]!, [[cols[i]!, pin('pdh', port)[1]]]))
  }
  feed('fl', ['ch00_neg', 'ch00_pos', 'ch01_neg', 'ch01_pos'], [53, 52, 51, 50])
  feed('bl', ['ch08_pos', 'ch08_neg', 'ch07_pos', 'ch07_neg'].reverse(), [50, 51, 52, 53].reverse())
  feed('br', ['ch10_neg', 'ch10_pos', 'ch11_neg', 'ch11_pos'].reverse(), [87, 86, 85, 84])
  feed('fr', ['ch19_pos', 'ch19_neg', 'ch18_pos', 'ch18_neg'], [84, 85, 86, 87])

  // Low-current channels climb a staircase of columns beside the PDH: Pigeon, radio, roboRIO.
  const low = (port: string, to: PortRef, col: number, row: number, approach?: number) =>
    link(['pdh', port], to, [[col, row], [approach ?? pin(to[0], to[1])[0], row]], 22)
  low('ch22_pos', ['pg', 'pos'], 78, -11)
  low('ch22_neg', ['pg', 'neg'], 79, -10)
  low('ch21_pos', ['radio', 'pos'], 80, -2, 44.5)
  low('ch21_neg', ['radio', 'neg'], 81, -3, 43.5)
  low('ch20_pos', ['rio', 'pos'], 82, -26)
  // The roboRIO power pins sit one above the other: the negative lead runs in along the body's top edge.
  low('ch20_neg', ['rio', 'neg'], 83, -22)
  p = { ...p, wires: p.wires.map(w => (w.to[0] === 'radio' || w.to[0] === 'rio' ? { ...w, awg: 18 } : w)) }

  // roboRIO to radio, RSL and encoder.
  link(['rio', 'ethernet'], ['radio', 'rio'], [[pin('rio', 'ethernet')[0], -24], [44, -24]])
  link(['rio', 'rsl_s'], ['rsl', 'lb'], [[26, -4], [26, pin('rsl', 'lb')[1] + 1]])
  link(['rio', 'rsl_gnd'], ['rsl', 'n'], [[pin('rio', 'rsl_gnd')[0], 5]])
  link(['rsl', 'la'], ['rsl', 'lb'], [[pin('rsl', 'la')[0], 3.5]])
  link(['enc', 'abs'], ['rio', 'dio0'], [[20, pin('enc', 'abs')[1]]])

  // VRM on ch09; its two 12V outputs each feed two CANcoders (2a: left modules, 500mA: right modules).
  link(['pdh', 'ch09_neg'], ['vrm', 'neg'], [[61, pin('pdh', 'ch09_neg')[1]]], 18)
  link(['pdh', 'ch09_pos'], ['vrm', 'pos'], [[60, pin('pdh', 'ch09_pos')[1]]], 18)
  const out = (port: string, to: string, side: 'pos' | 'neg', pts: Pt[]) => link(['vrm', port], [to, side], pts, 22)
  const [a, b, c, d] = ['out_12v_2a_pos', 'out_12v_2a_neg', 'out_12v_500ma_pos', 'out_12v_500ma_neg'].map(x => pin('vrm', x)[0]) as [number, number, number, number]
  // Lanes leave the output pins on rows counted from the end of the pin stub, so the two wires on one terminal part
  // there; the second wire on each negative (positive) terminal jogs into the gap between the groups first.
  const r = pin('vrm', 'out_12v_2a_pos')[1] + 1
  const jog = (c - b) / 3
  out('out_12v_2a_pos', 'bl_cc', 'pos', [[a, r], [24, r], [24, 83]])
  out('out_12v_2a_pos', 'fl_cc', 'pos', [[a, r + 1], [26, r + 1], [26, 37]])
  out('out_12v_2a_neg', 'fl_cc', 'neg', [[b, r + 2], [25, r + 2], [25, 38]])
  out('out_12v_2a_neg', 'bl_cc', 'neg', [[b + jog, r], [b + jog, r + 3], [27, r + 3], [27, 84]])
  out('out_12v_500ma_neg', 'fr_cc', 'neg', [[d, r], [110, r], [110, 2]])
  out('out_12v_500ma_neg', 'br_cc', 'neg', [[d, r + 1], [111, r + 1], [111, 48]])
  out('out_12v_500ma_pos', 'fr_cc', 'pos', [[c, r + 2], [112, r + 2], [112, 3]])
  out('out_12v_500ma_pos', 'br_cc', 'pos', [[c - jog, r], [c - jog, r + 3], [113, r + 3], [113, 49]])

  // CAN chain: roboRIO -> FL -> BL -> BR -> FR -> Pigeon -> PDH (terminated).
  link(['rio', 'can_h'], [krakens(modules[0])[0], 'can_h_1'], [[15, 0]])
  link(['rio', 'can_l'], [krakens(modules[0])[0], 'can_l_1'], [[17, 0]])
  modules.forEach((m, i) => {
    const [first, second] = krakens(m)
    const at = (pts: Pt[]) => pts.map(([x, y]) => m.f(x, y))
    // Each Kraken takes the chain in on pair 1 and passes it on from pair 2.
    link([first, 'can_h_2'], [second, 'can_h_1'], at([[15, 7], [15, 18]]))
    link([first, 'can_l_2'], [second, 'can_l_1'], at([[16, 7.5], [16, 18.5]]))
    link([second, 'can_h_2'], [`${m.key}_cc`, 'can_h_1'], at([[16, 27]]))
    link([second, 'can_l_2'], [`${m.key}_cc`, 'can_l_1'], at([[15, 28]]))
    const next = modules[i + 1]
    if (!next) return
    // FL -> BL and BR -> FR stay in one frame; BL -> BR crosses the bottom to the turned module.
    const nh = krakens(next)[0]
    const far = next.turned !== m.turned
    link([`${m.key}_cc`, 'can_h_2'], [nh, 'can_h_1'], far ? [m.f(19.75, 29), [next.f(15, 0)[0], m.f(0, 29)[1]]] : at([[19.75, 29], [15, 29]]))
    link([`${m.key}_cc`, 'can_l_2'], [nh, 'can_l_1'], far ? [m.f(18.75, 30), [next.f(17, 0)[0], m.f(0, 30)[1]]] : at([[18.75, 30], [17, 30]]))
  })
  link(['fr_cc', 'can_h_2'], ['pg', 'can_h_1'], [[pin('fr_cc', 'can_h_2')[0], -6]])
  link(['fr_cc', 'can_l_2'], ['pg', 'can_l_1'], [[pin('fr_cc', 'can_l_2')[0], -7]])
  link(['pg', 'can_h_2'], ['pdh', 'can_h_1'], [[pin('pg', 'can_h_2')[0], -8]])
  link(['pg', 'can_l_2'], ['pdh', 'can_l_1'], [[pin('pg', 'can_l_2')[0], -9]])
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
