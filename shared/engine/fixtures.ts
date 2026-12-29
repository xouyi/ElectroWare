import { catalog } from '../catalog'
import { translator } from '../i18n'
import type { Lang } from '../i18n'
import { addNote, addWire, addZone, emptyProject, portPosition } from '../project'
import type { PortRef, Project, ProjectNode, Wire } from '../project'

const same = (a: PortRef, b: PortRef) => a[0] === b[0] && a[1] === b[1]
const matches = (w: Wire, a: PortRef, b: PortRef) => (same(w.from, a) && same(w.to, b)) || (same(w.from, b) && same(w.to, a))

/** A complete, legal robot: battery, main breaker, PDH, Systemcore, radio, RSL, Kraken X60, SPARK MAX + NEO, CAN chain. */
export function referenceRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
    ({ id, device, x, y, rotation: 0, ...extra })
  let p: Project = {
    ...emptyProject(lang),
    name: L('Referans robot', 'Reference robot'),
    nodes: [
      node('bat', 'battery', 0, 40),
      node('brk', 'main_breaker', 30, 40),
      node('pdh', 'pdh', 50, 10, { termination: true, canId: 1, slots: { ch00: 40, ch01: 40, ch20: 10, ch21: 10 } }),
      node('rio', 'systemcore', 10, 0),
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
  // CAN chain: Systemcore S0 -> Kraken (splice) -> SPARK MAX -> PDH (terminated).
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) {
    wire(['rio', `can_${s}_s0`], [w, 'p1'])
    wire([w, 'p2'], ['kr1', `can_${s}_1`])
    wire([w, 'p3'], ['sm1', `can_${s}_1`])
    wire(['sm1', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  return p
}

/**
 * A small robot split into subsystems to show zones and notes: a two-Kraken shooter and a SPARK MAX + NEO intake,
 * each in its own zone, with the control and power parts in theirs. Wires carry no corners, so the router lays them out.
 */
export function subsystemRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
    ({ id, device, x, y, rotation: 0, ...extra })
  let p: Project = {
    ...emptyProject(lang),
    name: L('Shooter ve intake', 'Shooter and intake'),
    nodes: [
      node('rio', 'systemcore', 4, 6),
      node('radio', 'radio', 6, 30),
      node('rsl', 'rsl', 26, 30),
      node('bat', 'battery', 4, 50),
      node('brk', 'main_breaker', 34, 50),
      node('pdh', 'pdh', 50, 16, { termination: true, canId: 1, slots: { ch00: 40, ch01: 40, ch02: 40, ch20: 10, ch21: 10 } }),
      node('sh_top', 'kraken_x60', 80, 6, { canId: 10, label: L('Shooter üst', 'Shooter top') }),
      node('sh_bot', 'kraken_x60', 96, 6, { canId: 11, label: L('Shooter alt', 'Shooter bottom') }),
      node('in_sm', 'spark_max', 80, 36, { canId: 12, label: L('Intake sürücü', 'Intake controller') }),
      node('in_neo', 'neo', 96, 34, { label: L('Intake motoru', 'Intake motor') }),
    ],
  }
  const wire = (a: PortRef, b: PortRef, paired = false) => { p = addWire(p, a, b, paired) }
  wire(['bat', 'pos'], ['brk', 'batt'])
  wire(['brk', 'aux'], ['pdh', 'main_pos'])
  wire(['bat', 'neg'], ['pdh', 'main_neg'])
  wire(['pdh', 'ch20_pos'], ['rio', 'pos'], true)
  wire(['pdh', 'ch21_pos'], ['radio', 'pos'], true)
  wire(['pdh', 'ch00_pos'], ['sh_top', 'pos'], true)
  wire(['pdh', 'ch01_pos'], ['sh_bot', 'pos'], true)
  wire(['pdh', 'ch02_pos'], ['in_sm', 'pos'], true)
  wire(['rio', 'ethernet'], ['radio', 'rio'])
  wire(['rio', 'rsl_s'], ['rsl', 'lb'])
  wire(['rio', 'rsl_gnd'], ['rsl', 'n'])
  wire(['rsl', 'la'], ['rsl', 'lb'])
  for (const ph of ['a', 'b', 'c']) wire(['in_sm', ph], ['in_neo', ph])
  // CAN chain: Systemcore S0 -> shooter top -> shooter bottom -> intake SPARK MAX -> PDH (terminated).
  for (const s of ['h', 'l']) {
    wire(['rio', `can_${s}_s0`], ['sh_top', `can_${s}_1`])
    wire(['sh_top', `can_${s}_2`], ['sh_bot', `can_${s}_1`])
    wire(['sh_bot', `can_${s}_2`], ['in_sm', `can_${s}_1`])
    wire(['in_sm', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  p = addZone(p, { name: L('Kontrol', 'Control'), description: L('Systemcore, radyo ve RSL', 'Systemcore, radio and RSL'), x: 1, y: 2, w: 36, h: 40, color: 'cyan' })
  p = addZone(p, { name: L('Güç', 'Power'), description: L('Akü ve 120 A ana şalter', 'Battery and 120 A main breaker'), x: 1, y: 46, w: 42, h: 18, color: 'orange' })
  p = addZone(p, { name: 'Shooter', description: L('İki Kraken X60, ters yönde döner', 'Two Kraken X60 spinning opposite ways'), x: 76, y: 2, w: 58, h: 24, color: 'red' })
  p = addZone(p, { name: 'Intake', description: 'SPARK MAX + NEO', x: 76, y: 30, w: 58, h: 24, color: 'green' })
  p = addNote(p, { text: L('Shooter motorları 40 A şalter ve 12 AWG kabloyla beslenir. CAN ID: 10 ve 11.', 'Shooter motors are fed by 40 A breakers and 12 AWG wire. CAN ID: 10 and 11.'), x: 114, y: 6, w: 18, h: 12, color: 'red' })
  p = addNote(p, { text: L('Intake NEO faz kabloları A-B-C sırasıyla SPARK MAX çıkışlarına gider. CAN ID: 12.', 'Intake NEO phase wires go to the SPARK MAX outputs in A-B-C order. CAN ID: 12.'), x: 114, y: 34, w: 18, h: 12, color: 'green' })
  p = addNote(p, { text: L('CAN zinciri Systemcore\'da başlar, PDH\'de biter. PDH sonlandırması açık.', 'The CAN chain starts at the Systemcore and ends at the PDH. PDH termination is on.'), x: 50, y: 48, w: 22, h: 8 })
  return p
}

/**
 * A complete swerve chassis to start from, every part upright (rotation 0): four modules (drive and steer Kraken X60,
 * CANcoder) at the corners around the PDH, one Systemcore CAN chain through every module, the Pigeon and the PDH
 * (terminated). The VRM (PDH 20A, R621) feeds the CANcoders from its 12V outputs; Systemcore, radio, Pigeon and Limelight
 * each have their own 10A low-current channel; the encoder is wired 3-wire to Smart I/O 0.
 * Every wire has explicit waypoints (grid cells) so each run keeps its own lane; lanes are computed from catalog pin
 * positions and part sizes, so they follow recalibrated pins.
 */
export function swerveRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  type Pt = [number, number]
  const K = catalog.kraken_x60!
  const GAP = 4 // cells between the two Krakens of a module
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
    ({ id, device, x, y, rotation: 0, ...extra })
  // X, Y: top-left of the module's drive Kraken; the steer Kraken sits GAP cells to its right, the CANcoder beyond.
  const modules = [
    { key: 'fl', name: L('Ön Sol', 'Front left'), X: 4, Y: 14, left: true, id: 10, ch: ['ch10', 'ch11'] },
    { key: 'bl', name: L('Arka Sol', 'Back left'), X: 4, Y: 48, left: true, id: 40, ch: ['ch18', 'ch19'] },
    { key: 'fr', name: L('Ön Sağ', 'Front right'), X: 102, Y: 14, left: false, id: 20, ch: ['ch09', 'ch08'] },
    { key: 'br', name: L('Arka Sağ', 'Back right'), X: 102, Y: 48, left: false, id: 30, ch: ['ch02', 'ch01'] },
  ] as const
  const steerX = (X: number) => X + K.width + GAP
  const ccX = (X: number) => steerX(X) + K.width + 4
  const amps: Record<string, number> = { ch00: 10, ch05: 10, ch07: 10, ch12: 10, ch20: 10, ch21: 10, ch22: 10, ch23: 10 }
  for (const m of modules) for (const c of m.ch) amps[c] = 40
  let p: Project = {
    ...emptyProject(lang),
    name: L('Swerve şasi', 'Swerve chassis'),
    nodes: [
      node('pdh', 'pdh', 80, 30, { termination: true, canId: 1, slots: amps }),
      node('bat', 'battery', 56, 76, { label: L('Akü', 'Battery') }),
      node('brk', 'main_breaker', 80, 62, { label: L('Ana şalter', 'Main breaker') }),
      node('rio', 'systemcore', 30, 67),
      node('radio', 'radio', 50, 56),
      node('rsl', 'rsl', 30, 82),
      node('enc', 'through_bore_encoder', 39, 84, { label: L('Yardımcı Enkoder', 'Spare encoder') }),
      node('ll', 'limelight_4', 104, 71, { label: 'Limelight' }),
      node('vrm', 'vrm', 67, 55),
      node('pg', 'pigeon2', 67, 64, { canId: 50, label: L('Jiroskop', 'Gyro') }),
      ...modules.flatMap(m => [
        node(`${m.key}_drive`, 'kraken_x60', m.X, m.Y, { canId: m.id + 1, label: L(`${m.name} Sürüş`, `${m.name} drive`) }),
        node(`${m.key}_steer`, 'kraken_x60', steerX(m.X), m.Y, { canId: m.id + 2, label: L(`${m.name} Dönüş`, `${m.name} steer`) }),
        node(`${m.key}_cc`, 'cancoder', ccX(m.X), m.Y + 4, { canId: m.id + 3, label: L(`${m.name} Enkoder`, `${m.name} encoder`) }),
      ]),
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

  // Main power: battery -> breaker -> PDH, battery negative straight to the PDH; no lane crosses another.
  const [bx, by] = pin('bat', 'pos')
  link(['bat', 'pos'], ['brk', 'batt'], [[bx + 2, by], [bx + 2, 74], [78, 74], [78, 61], [pin('brk', 'batt')[0], 61]])
  link(['brk', 'aux'], ['pdh', 'main_pos'], [[pin('brk', 'aux')[0], 72], [pin('pdh', 'main_pos')[0], 72]])
  link(['bat', 'neg'], ['pdh', 'main_neg'], [[pin('pdh', 'main_neg')[0], pin('bat', 'neg')[1]]])

  // Module power: rows above each module, one per lead; the upper PDH pin takes the inner column and the highest row
  // and goes furthest, so no two lanes cross.
  for (const m of modules) {
    const [drive, steer] = [`${m.key}_drive`, `${m.key}_steer`]
    const [a, b] = m.ch
    const sx = steerX(m.X)
    const plan: [string, PortRef, number][] = m.left
      ? [[`${a}_neg`, [drive, 'neg'], m.X - 2], [`${a}_pos`, [drive, 'pos'], m.X + K.width + 1],
          [`${b}_neg`, [steer, 'neg'], sx - 1], [`${b}_pos`, [steer, 'pos'], sx + K.width + 2]]
      : [[`${a}_pos`, [steer, 'pos'], sx + K.width + 2], [`${a}_neg`, [steer, 'neg'], sx - 1],
          [`${b}_pos`, [drive, 'pos'], m.X + K.width + 1], [`${b}_neg`, [drive, 'neg'], m.X - 2]]
    plan.forEach(([port, to, col], i) => {
      const lane = m.left ? 78 - i : 95 + i
      link(['pdh', port], to, [[lane, m.Y - 4 + i], [col, m.Y - 4 + i]])
    })
  }

  // CAN chain: Systemcore S0 -> BL -> FL (round the far left) -> FR (over the top) -> BR -> Pigeon (round the bottom) -> PDH.
  const mod = (k: string) => modules.find(m => m.key === k)!
  const ends = (k: string) => {
    const m = mod(k)
    return { d: `${m.key}_drive`, c: `${m.key}_cc`, h: pin(`${m.key}_drive`, 'can_h_1')[0], l: pin(`${m.key}_drive`, 'can_l_1')[0],
      ch: pin(`${m.key}_cc`, 'can_h_2')[0], cl: pin(`${m.key}_cc`, 'can_l_2')[0] }
  }
  const [bl, fl, fr, br] = ['bl', 'fl', 'fr', 'br'].map(ends) as [ReturnType<typeof ends>, ReturnType<typeof ends>, ReturnType<typeof ends>, ReturnType<typeof ends>]
  link(['rio', 'can_h_s0'], [bl.d, 'can_h_1'], [[37.3, 67], [37.3, 63.5], [bl.h, 63.5]])
  link(['rio', 'can_l_s0'], [bl.d, 'can_l_1'], [[pin('rio', 'can_l_s0')[0], 63], [bl.l, 63]])
  link([bl.c, 'can_h_2'], [fl.d, 'can_h_1'], [[bl.ch, 62], [0, 62], [0, 28.5], [fl.h, 28.5]])
  link([bl.c, 'can_l_2'], [fl.d, 'can_l_1'], [[bl.cl, 61.5], [0.5, 61.5], [0.5, 28], [fl.l, 28]])
  link([fl.c, 'can_h_2'], [fr.d, 'can_h_1'], [[fl.ch, 29.5], [-1, 29.5], [-1, 7], [134, 7], [134, 28.5], [fr.h, 28.5]])
  link([fl.c, 'can_l_2'], [fr.d, 'can_l_1'], [[fl.cl, 29], [-0.5, 29], [-0.5, 7.5], [133.5, 7.5], [133.5, 28], [fr.l, 28]])
  link([fr.c, 'can_h_2'], [br.d, 'can_h_1'], [[fr.ch, 29.5], [133, 29.5], [133, 62.5], [br.h, 62.5]])
  link([fr.c, 'can_l_2'], [br.d, 'can_l_1'], [[fr.cl, 29], [132.5, 29], [132.5, 62], [br.l, 62]])
  link([br.c, 'can_h_2'], ['pg', 'can_h_1'], [[br.ch, 90.5], [53.5, 90.5], [53.5, 72.5], [pin('pg', 'can_h_1')[0], 72.5]])
  link([br.c, 'can_l_2'], ['pg', 'can_l_1'], [[br.cl, 90], [54, 90], [54, 73], [pin('pg', 'can_l_1')[0], 73]])
  link(['pg', 'can_h_2'], ['pdh', 'can_h_1'], [[pin('pg', 'can_h_2')[0], 74], [77, 74], [77, 59.5], [pin('pdh', 'can_h_1')[0], 59.5]])
  link(['pg', 'can_l_2'], ['pdh', 'can_l_1'], [[pin('pg', 'can_l_2')[0], 73.5], [76.5, 73.5], [76.5, 59], [pin('pdh', 'can_l_1')[0], 59]])

  // CAN inside each module (after the chain, so an old save's first wire on a Kraken pin is still its pair 1 in): drive pair 2 -> steer pair 1 -> steer pair 2 -> CANcoder pair 1, on rows below the Krakens.
  for (const m of modules) {
    const [drive, steer, cc] = [`${m.key}_drive`, `${m.key}_steer`, `${m.key}_cc`]
    const r = m.Y + K.height
    link([drive, 'can_l_2'], [steer, 'can_l_1'], [[pin(drive, 'can_l_2')[0], r + 1], [pin(steer, 'can_l_1')[0], r + 1]])
    link([drive, 'can_h_2'], [steer, 'can_h_1'], [[pin(drive, 'can_h_2')[0], r + 2], [pin(steer, 'can_h_1')[0], r + 2]])
    link([steer, 'can_l_2'], [cc, 'can_l_1'], [[pin(steer, 'can_l_2')[0], r + 3], [pin(cc, 'can_l_1')[0], r + 3]])
    link([steer, 'can_h_2'], [cc, 'can_h_1'], [[pin(steer, 'can_h_2')[0], r + 4], [pin(cc, 'can_h_1')[0], r + 4]])
  }

  // Low-current channels (10A breakers or fuses) for the CANcoders, Systemcore, radio, VRM and Limelight. On each side the
  // upper PDH pin turns furthest out, so the lanes nest.
  const lead = (ch: string, to: string, pts: (side: 'pos' | 'neg') => Pt[]) => {
    for (const side of ['pos', 'neg'] as const) link(['pdh', `${ch}_${side}`], [to, side], pts(side), to === 'rio' ? 20 : 18)
  }
  // CANcoders: in from below, beside their CAN pins (negative on the left, positive on the right).
  const ccFeed = (ch: string, cc: string) => {
    const row = pin(cc, 'pos')[1] + 1.6
    const col = (side: 'pos' | 'neg') => pin(cc, side)[0] + (side === 'neg' ? -1.5 : 1.5)
    lead(ch, cc, side => [[col(side), pin('pdh', `${ch}_${side}`)[1]], [col(side), row], [pin(cc, side)[0], row]])
  }
  ccFeed('ch12', 'fl_cc')
  ccFeed('ch20', 'bl_cc')
  ccFeed('ch07', 'fr_cc')
  ccFeed('ch05', 'br_cc')
  lead('ch21', 'rio', side => [[pin('rio', side)[0], pin('pdh', `ch21_${side}`)[1]]])
  lead('ch22', 'radio', side => [[side === 'neg' ? 65 : 65.5, pin('pdh', `ch22_${side}`)[1]], [side === 'neg' ? 65 : 65.5, pin('radio', side)[1]]])
  lead('ch23', 'vrm', side => [[pin('vrm', side)[0], pin('pdh', `ch23_${side}`)[1]]])
  // The Limelight sits below the right modules: down beside the PDH, over its top and in from its right.
  lead('ch00', 'll', (side) => {
    const [col, row, turn] = side === 'pos' ? [96, 68.5, 116] : [95.4, 69.1, 115.4]
    return [[col, pin('pdh', `ch00_${side}`)[1]], [col, row], [turn, row], [turn, pin('ll', side)[1]]]
  })
  // The VRM's 12V 2A output feeds the Pigeon.
  link(['vrm', 'out_12v_2a_pos'], ['pg', 'pos'], [[66.25, 71.5], [pin('pg', 'pos')[0], 71.5]], 22)
  link(['vrm', 'out_12v_2a_neg'], ['pg', 'neg'], [[66.75, 72], [pin('pg', 'neg')[0], 72]], 22)

  // Ethernet: Systemcore to the radio RIO port (R703); Limelight along the bottom to radio AUX1.
  link(['rio', 'ethernet'], ['radio', 'rio'], [[64.6, pin('rio', 'ethernet')[1]], [64.6, pin('radio', 'rio')[1]]])
  link(['ll', 'ethernet'], ['radio', 'aux1'], [[pin('ll', 'ethernet')[0], 89], [49, 89], [49, pin('radio', 'aux1')[1]]])

  // RSL: + along Lb's lead row, - to N, La-Lb jumper (WPILib wiring, R709), round the outside of both parts.
  const lbRow = pin('rsl', 'lb')[1] + 1
  link(['rio', 'rsl_s'], ['rsl', 'lb'], [[28, pin('rio', 'rsl_s')[1]], [28, lbRow]], 22)
  link(['rio', 'rsl_gnd'], ['rsl', 'n'], [[28.5, pin('rio', 'rsl_gnd')[1]], [28.5, lbRow + 1.25], [pin('rsl', 'n')[0], lbRow + 1.25]], 22)
  link(['rsl', 'la'], ['rsl', 'lb'], [[pin('rsl', 'la')[0], lbRow + 0.75]], 22)

  // Encoder, 3-wire on Smart I/O 0: the three pins sit one below the other, so S, + and - fan out inside the body, then
  // run over the encoder and in from its right.
  const io = (port: string, to: string, col: number, row: number, turn: number) =>
    link(['rio', port], ['enc', to], [[col, 76], [col, row], [turn, row], [turn, pin('enc', to)[1]]], 22)
  io('io0', 'abs', 33.4, 78.5, 46.5)
  io('io0_3v3', 'pos', 33, 79, 46)
  io('io0_gnd', 'neg', 33.8, 78, 47)

  // Subsystem areas (no electrical meaning): both drive sides and the control parts.
  p = {
    ...p,
    zones: [
      { id: 'z1', name: L('Sol sürüş', 'Left drive'), description: L('Ön ve arka sol swerve modülleri', 'Front and back left swerve modules'), x: 1, y: 9, w: 33, h: 51.6, color: 'blue' },
      { id: 'z2', name: L('Sağ sürüş', 'Right drive'), description: L('Ön ve arka sağ swerve modülleri', 'Front and back right swerve modules'), x: 99, y: 9, w: 33, h: 51.6, color: 'blue' },
      { id: 'z3', name: L('Kontrol', 'Control'), description: L('Systemcore, RSL, enkoder', 'Systemcore, RSL, encoder'), x: 26, y: 66, w: 22.5, h: 31, color: 'cyan' },
    ],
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
