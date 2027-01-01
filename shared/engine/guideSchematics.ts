// Three realistic projects used by the guide tests (and saved under examples/ by scripts/build-examples.ts): a kitbot tank drive, a swerve
// corner pair with a VRM, and a mechanism robot with an MPM, a CANivore and Ethernet. Each validates clean.
import { paintBuses } from '../canBus'
import { catalog } from '../catalog'
import { translator } from '../i18n'
import type { Lang } from '../i18n'
import { addNote, addWire, addZone, emptyProject, nodesInZone, portPosition } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { outgoingWires, setVirtual } from '../virtual'

type Pt = [number, number]
interface Opts { paired?: boolean; awg?: number; color?: string; via?: Pt[] }

/** Small builder: `node` places a part, `wire` adds a wire (and its pair) and throws when the project refuses it. */
function builder(lang: Lang, name: string) {
  let p: Project = { ...emptyProject(lang), name }
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}) => {
    p = { ...p, nodes: [...p.nodes, { id, device, x, y, rotation: 0, ...extra }] }
  }
  const wire = (a: PortRef, b: PortRef, o: Opts = {}) => {
    const before = p.wires.length
    p = addWire(p, a, b, o.paired ?? false, o.via)
    if (p.wires.length === before) throw new Error(`guideSchematics: ${a.join('.')} -> ${b.join('.')} refused`)
    p = { ...p, wires: p.wires.map((w, i) => (i < before ? w : { ...w, ...(o.awg ? { awg: o.awg } : {}), ...(o.color ? { color: o.color } : {}) })) }
  }
  /** Canvas cell of a pin. */
  const pin = (id: string, port: string): Pt => {
    const n = p.nodes.find(x => x.id === id)!
    const q = portPosition(n, catalog[n.device]!, port)
    return [q.x, q.y]
  }
  /** Three phase leads to a motor turned to face its controller: B straight, A and C swap sides in the gap between them. */
  const phases = (ctrl: string, motor: string) => {
    const [x0] = pin(ctrl, 'a'), [x1] = pin(motor, 'a')
    ;(['a', 'b', 'c'] as const).forEach((ph, i) => {
      const x = x1 - (x1 - x0 - 1) * [0.6, 0.45, 0.3][i]!
      wire([ctrl, ph], [motor, ph], { via: [[x, pin(ctrl, ph)[1]], [x, pin(motor, ph)[1]]] })
    })
  }
  /** Both CAN lines between two pins: `a.can_h_x -> b.can_h_y` and the L pair. */
  const can = (a: string, ap: string, b: string, bp: string) => {
    for (const s of ['h', 'l']) wire([a, `can_${s}${ap}`], [b, `can_${s}${bp}`])
  }
  /** Battery, 120 A main breaker and PDH main input (6 AWG each, R609). */
  const main = (bat: string, brk: string, pdh: string) => {
    wire([bat, 'pos'], [brk, 'batt'])
    wire([brk, 'aux'], [pdh, 'main_pos'])
    wire([bat, 'neg'], [pdh, 'main_neg'])
  }
  /** Systemcore RSL: + to Lb, - to N, La-Lb jumper (R709). */
  const rsl = (rio: string, lamp: string) => {
    wire([rio, 'rsl_s'], [lamp, 'lb'])
    wire([rio, 'rsl_gnd'], [lamp, 'n'])
    wire([lamp, 'la'], [lamp, 'lb'])
  }
  return { get p() { return p }, set p(v: Project) { p = v }, node, wire, pin, phases, can, main, rsl }
}

/** Kitbot: tank drive, four SPARK MAX + NEO, each NEO turned to face its controller, CAN chain ending at the PDH TERM switch. */
export function kitbotRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Kitbot tank sürüş', 'Kitbot tank drive'))
  b.node('rio', 'systemcore', 4, 7)
  b.node('radio', 'radio', 4, 22)
  b.node('rsl', 'rsl', 24, 22)
  b.node('bat', 'battery', 4, 44)
  b.node('brk', 'main_breaker', 30, 40)
  b.node('pdh', 'pdh', 40, 4, { termination: true, canId: 1, slots: { ch00: 40, ch01: 40, ch02: 40, ch03: 40, ch20: 10, ch21: 10 } })
  const drives = [['lf', L('Sol ön', 'Front left')], ['lb', L('Sol arka', 'Back left')], ['rf', L('Sağ ön', 'Front right')], ['rb', L('Sağ arka', 'Back right')]] as const
  drives.forEach(([k, name], i) => {
    b.node(`${k}_sm`, 'spark_max', 66, 3 + 10 * i, { canId: 1 + i, label: `${name} SPARK MAX` })
    b.node(`${k}_neo`, 'neo', 82, 1 + 10 * i, { rotation: 180, label: `${name} NEO` })
  })
  b.main('bat', 'brk', 'pdh')
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 20 })
  b.wire(['pdh', 'ch21_pos'], ['radio', 'pos'], { paired: true, awg: 18 })
  // The top channel feeds the top controller, so the leads fan out without crossing.
  const lanes = [[56, 56.7], [57.4, 58.1], [57.4, 56.7], [56, 55.3]] as const
  drives.forEach(([k], i) => (['pos', 'neg'] as const).forEach((side, j) => {
    const from: PortRef = ['pdh', `ch0${3 - i}_${side}`], to: PortRef = [`${k}_sm`, side], x = lanes[i]![j]!
    b.wire(from, to, { via: [[x, b.pin(...from)[1]], [x, b.pin(...to)[1]]] })
  }))
  for (const [k] of drives) b.phases(`${k}_sm`, `${k}_neo`)
  b.wire(['rio', 'ethernet'], ['radio', 'rio'])
  b.rsl('rio', 'rsl')
  // CAN: Systemcore S0 -> LF -> LB -> RF -> RB -> PDH (TERM on), over the top and then down the controllers' left side.
  // S0's H and L pins sit one above the other: H goes round the outside of L instead of down across the controller.
  const y = (id: string, port: string) => b.pin(id, port)[1]
  b.wire(['rio', 'can_h_s0'], ['lf_sm', 'can_h_1'], { via: [[11.3, y('rio', 'can_h_s0')], [11.3, 1.5], [63.4, 1.5], [63.4, y('lf_sm', 'can_h_1')]] })
  b.wire(['rio', 'can_l_s0'], ['lf_sm', 'can_l_1'], { via: [[b.pin('rio', 'can_l_s0')[0], 2.1], [62.8, 2.1], [62.8, y('lf_sm', 'can_l_1')]] })
  for (const [a, z] of [['lf_sm', 'lb_sm'], ['lb_sm', 'rf_sm'], ['rf_sm', 'rb_sm']] as const) for (const [s, x] of [['h', 64.2], ['l', 64.8]] as const)
    b.wire([a, `can_${s}_2`], [z, `can_${s}_1`], { via: [[x, y(a, `can_${s}_2`)], [x, y(z, `can_${s}_1`)]] })
  for (const [s, x, row] of [['h', 64.2, 41], ['l', 63.6, 40.4]] as const)
    b.wire(['rb_sm', `can_${s}_2`], ['pdh', `can_${s}_1`], { via: [[x, y('rb_sm', `can_${s}_2`)], [x, row - 1], [x, row], [b.pin('pdh', `can_${s}_1`)[0], row]] })
  return b.p
}

/**
 * Pneumatic robot: a four Kraken X60 tank drive and a complete air system on a REV Pneumatic Hub. The hub (20 A breaker, CAN)
 * runs the compressor, reads the pressure switch and drives a single-coil and a double-coil valve on channels 0, 1 and 2.
 * CAN: Systemcore S0 -> right rear ... left front Kraken -> PH -> PDH (TERM on). The hub is turned to face the PDH.
 */
export function pneumaticRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Pnömatik robot', 'Pneumatic robot'))
  b.node('rio', 'systemcore', 4, 7)
  b.node('radio', 'radio', 4, 22)
  b.node('rsl', 'rsl', 24, 22)
  b.node('bat', 'battery', 4, 46)
  b.node('brk', 'main_breaker', 30, 42)
  b.node('pdh', 'pdh', 40, 6, { termination: true, canId: 1, slots: { ch09: 40, ch08: 40, ch07: 40, ch06: 40, ch02: 20, ch20: 10, ch21: 10 } })
  const drives = [['lf', L('Sol ön', 'Front left')], ['lb', L('Sol arka', 'Back left')], ['rf', L('Sağ ön', 'Front right')], ['rb', L('Sağ arka', 'Back right')]] as const
  drives.forEach(([k, name], i) => b.node(k, 'kraken_x60', 67 + 13 * i, 4, { canId: 11 + i, label: L(`${name} sürüş`, `${name} drive`) }))
  b.node('ph', 'ph', 74, 27, { rotation: 180, canId: 2, label: L('Pnömatik kontrol modülü', 'Pneumatic control module') })
  b.node('comp', 'compressor', 97, 24, { label: L('Kompresör (havayı basar)', 'Compressor (makes the air)') })
  b.node('psw', 'pressure_switch', 97, 45, { label: L('Basınç şalteri', 'Pressure switch') })
  b.node('v_claw', 'solenoid_double', 84, 60, { label: L('Kıskaç valfi (çift bobin)', 'Claw valve (double coil)') })
  b.node('v_in', 'solenoid_single', 84, 69, { label: L('Intake valfi (tek bobin)', 'Intake valve (single coil)') })

  const x = (id: string, port: string) => b.pin(id, port)[0], y = (id: string, port: string) => b.pin(id, port)[1]
  b.main('bat', 'brk', 'pdh')
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 20 })
  b.wire(['pdh', 'ch21_pos'], ['radio', 'pos'], { paired: true, awg: 18 })
  b.wire(['rio', 'ethernet'], ['radio', 'rio'])
  b.rsl('rio', 'rsl')
  // Drive power over the top: the uppermost channel turns first and goes furthest, so no two leads cross.
  ;[...drives].reverse().forEach(([k], i) => (['pos', 'neg'] as const).forEach((side, j) => {
    const lane = 2 * i + j, col = b.pin(k, side)[0] + (side === 'pos' ? 3.4 : -3.4)
    b.wire(['pdh', `ch0${9 - i}_${side}`], [k, side], { via: [[56 + 0.8 * lane, y('pdh', `ch0${9 - i}_${side}`)], [56 + 0.8 * lane, -4.5 + 0.8 * lane], [col, -4.5 + 0.8 * lane], [col, y(k, side)]] })
  }))
  // Hub power: its own 20 A channel.
  for (const [side, col] of [['pos', 59], ['neg', 58.2]] as const)
    b.wire(['pdh', `ch02_${side}`], ['ph', side], { awg: 14, via: [[col, y('pdh', `ch02_${side}`)], [col, y('ph', side)]] })
  // CAN: over the top and round the right to the last Kraken, back along the row, then the hub and the PDH.
  b.wire(['rio', 'can_h_s0'], ['rb', 'can_h_1'], { via: [[11.3, y('rio', 'can_h_s0')], [11.3, -9], [118.1, -9], [118.1, 15.1], [x('rb', 'can_h_1'), 15.1]] })
  b.wire(['rio', 'can_l_s0'], ['rb', 'can_l_1'], { via: [[x('rio', 'can_l_s0'), -8.4], [117.5, -8.4], [117.5, 14.5], [x('rb', 'can_l_1'), 14.5]] })
  for (const [a, z] of [['rb', 'rf'], ['rf', 'lb'], ['lb', 'lf']] as const) for (const [s, row] of [['h', 16.3], ['l', 15.7]] as const)
    b.wire([a, `can_${s}_2`], [z, `can_${s}_1`], { via: [[x(a, `can_${s}_2`), row], [x(z, `can_${s}_1`), row]] })
  for (const s of ['h', 'l'] as const)
    b.wire(['lf', `can_${s}_2`], ['ph', `can_${s}_2`], { via: [[x('lf', `can_${s}_2`), y('ph', `can_${s}_2`)]] })
  for (const [s, col, row] of [['h', 64, 36.6], ['l', 64.6, 37.2]] as const)
    b.wire(['ph', `can_${s}_1`], ['pdh', `can_${s}_1`], { via: [[col, y('ph', `can_${s}_1`)], [col, row], [x('pdh', `can_${s}_1`), row]] })
  // Compressor output and pressure switch input on the hub's right side.
  for (const [side, row, col] of [['pos', 25.6, 93.4], ['neg', 24.8, 94.2]] as const)
    b.wire(['ph', `comp_${side}`], ['comp', side], { awg: 14, via: [[x('ph', `comp_${side}`), row], [col, row], [col, y('comp', side)]] })
  for (const [n, to, row] of [[1, 'b', 41.6], [2, 'a', 42.3]] as const)
    b.wire(['ph', `psw_${n}`], ['psw', to], { via: [[x('ph', `psw_${n}`), row], [x('psw', to), row]] })
  // Valves: channel 0 the single coil, 1 and 2 coils A and B of the double one.
  const coil = (ch: number, id: string, coilName: string) => (['pos', 'neg'] as const).forEach((side) => {
    const from: PortRef = ['ph', `sol${ch}_${side}`], to: PortRef = [id, `${coilName}${side}`]
    // The hub's terminals are close together: the leads spread out just below it.
    const col = 75.4 + 0.7 * (2 * ch + (side === 'pos' ? 1 : 0)), fan = 36.2 - 0.5 * (2 * ch + (side === 'pos' ? 1 : 0))
    const end: Pt[] = coilName === 'b_'
      ? (side === 'pos' ? [[col, 57.6], [98.8, 57.6]] : [[col, 58.3], [98.1, 58.3]]) : [[col, y(...to)]]
    if (coilName === 'b_') end.push([end.at(-1)![0], y(...to)])
    b.wire(from, to, { via: [[x(...from), fan], [col, fan], ...end] })
  })
  coil(0, 'v_in', '')
  coil(1, 'v_claw', 'a_')
  coil(2, 'v_claw', 'b_')

  let p = b.p
  p = addZone(p, { name: L('Sürüş', 'Drivetrain'), description: L('Dört Kraken X60, her biri 40 A kanalda', 'Four Kraken X60, each on a 40 A channel'), x: 63, y: -5.8, w: 53.8, h: 23.3, color: 'blue' })
  p = addZone(p, { name: L('Hava kaynağı', 'Air supply'), description: L('Kompresör ve basınç şalteri', 'Compressor and pressure switch'), x: 92, y: 20, w: 27, h: 33, color: 'cyan' })
  p = addZone(p, { name: L('Valfler', 'Valves'), description: L('Pistonları süren iki valf', 'Two valves that drive the cylinders'), x: 80, y: 56, w: 21, h: 20, color: 'violet' })
  p = addNote(p, { text: L('PH kompresörü çalıştırır; tanklar dolunca basınç şalteri açılır, PH durdurur.', 'The PH runs the compressor; when the tanks are full the pressure switch opens and the PH stops it.'), x: 4, y: 61, w: 22, h: 16, color: 'cyan' })
  p = addNote(p, { text: L('Tek bobin: enerji kesilince piston geri döner. Çift bobin: yerinde kalır.', 'Single coil: the cylinder returns when power is cut. Double coil: it stays put.'), x: 28, y: 61, w: 22, h: 16, color: 'violet' })
  p = addNote(p, { text: L('Hortumlar çizilmez: tank, tahliye valfi, boşaltma vanası, regülatör ve manometre de gerekir.', 'Tubing is not drawn: you also need tanks, relief and dump valves, a regulator and gauges.'), x: 52, y: 61, w: 22, h: 16, color: 'amber' })
  return p
}

/**
 * Swerve corner pair: front left and front right modules (drive + steer Kraken X60, CANcoder), Pigeon 2, VRM on a 10 A
 * low-current channel feeding the Pigeon and CANcoders (12 V) and a second encoder (5 V), a through-bore encoder 3-wire on
 * Smart I/O 0. CAN: Systemcore -> FL -> FR -> PDH (TERM off, mid-chain) -> Pigeon -> 120 Ω terminator.
 */
export function swervePairRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Swerve çift modül ve VRM', 'Swerve module pair and VRM'))
  b.node('rio', 'systemcore', 40, 2)
  b.node('radio', 'radio', 40, 24)
  b.node('rsl', 'rsl', 62, 24)
  b.node('bat', 'battery', 4, 70)
  b.node('brk', 'main_breaker', 30, 62)
  b.node('pdh', 'pdh', 44, 36, { canId: 1, slots: { ch00: 40, ch01: 40, ch02: 40, ch03: 40, ch20: 10, ch21: 10, ch22: 10 } })
  b.node('vrm', 'vrm', 62, 40)
  b.node('pg', 'pigeon2', 62, 52, { canId: 30, label: 'Pigeon 2' })
  b.node('term', 'can_terminator', 72, 54, { label: L('CAN sonlandırıcı', 'CAN terminator') })
  b.node('enc1', 'through_bore_encoder', 24, 4, { label: L('Kol enkoderi', 'Arm encoder') })
  b.node('enc2', 'through_bore_encoder', 24, 20, { label: L('Dönüş enkoderi', 'Steering encoder') })
  const mods = [['fl', L('Ön sol', 'Front left'), 4, 36, 1], ['fr', L('Ön sağ', 'Front right'), 80, 36, 2]] as const
  for (const [k, name, x, y, i] of mods) {
    b.node(`${k}_drive`, 'kraken_x60', x, y, { canId: 10 * i + 1, label: L(`${name} sürüş`, `${name} drive`) })
    b.node(`${k}_steer`, 'kraken_x60', x + 10, y, { canId: 10 * i + 2, label: L(`${name} dönüş`, `${name} steer`) })
    b.node(`${k}_cc`, 'cancoder', x + 20, y + 4, { canId: 10 * i + 3, label: `${name} CANcoder` })
  }
  b.main('bat', 'brk', 'pdh')
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 20 })
  b.wire(['pdh', 'ch21_pos'], ['radio', 'pos'], { paired: true, awg: 18 })
  b.wire(['pdh', 'ch22_pos'], ['vrm', 'pos'], { paired: true, awg: 18 })
  b.wire(['pdh', 'ch00_pos'], ['fl_drive', 'pos'], { paired: true })
  b.wire(['pdh', 'ch01_pos'], ['fl_steer', 'pos'], { paired: true })
  b.wire(['pdh', 'ch02_pos'], ['fr_drive', 'pos'], { paired: true })
  b.wire(['pdh', 'ch03_pos'], ['fr_steer', 'pos'], { paired: true })
  // VRM 12 V / 2 A: Pigeon on the first pair, the two CANcoders beside it; VRM 5 V / 2 A: the second encoder (R622: 22 AWG).
  const vrm = (out: string, to: string, pair = '') => {
    b.wire(['vrm', `${out}_pos${pair}`], [to, 'pos'], { awg: 22 })
    b.wire(['vrm', `${out}_neg${pair}`], [to, 'neg'], { awg: 22 })
  }
  vrm('out_12v_2a', 'pg')
  vrm('out_12v_2a', 'fl_cc')
  vrm('out_12v_2a', 'fr_cc', '_2')
  vrm('out_5v_2a', 'enc2')
  // Through-bore encoder 3-wire on Smart I/O 0 (S, 3.3V, GND); the second encoder gives only its signal to Smart I/O 1.
  b.wire(['rio', 'io0'], ['enc1', 'abs'], { awg: 22 })
  b.wire(['rio', 'io0_3v3'], ['enc1', 'pos'], { awg: 22 })
  b.wire(['rio', 'io0_gnd'], ['enc1', 'neg'], { awg: 22 })
  b.wire(['rio', 'io1'], ['enc2', 'abs'], { awg: 22 })
  b.wire(['rio', 'ethernet'], ['radio', 'rio'])
  b.rsl('rio', 'rsl')
  // CAN: Systemcore S0 -> FL drive -> FL steer -> FL CANcoder -> FR drive -> FR steer -> FR CANcoder -> PDH -> Pigeon -> terminator.
  b.can('rio', '_s0', 'fl_drive', '_1')
  b.can('fl_drive', '_2', 'fl_steer', '_1')
  b.can('fl_steer', '_2', 'fl_cc', '_1')
  b.can('fl_cc', '_2', 'fr_drive', '_1')
  b.can('fr_drive', '_2', 'fr_steer', '_1')
  b.can('fr_steer', '_2', 'fr_cc', '_1')
  b.can('fr_cc', '_2', 'pdh', '_1')
  b.can('pdh', '_2', 'pg', '_1')
  b.can('pg', '_2', 'term', '')
  let p = b.p
  p = addZone(p, { name: L('Sol modül', 'Left module'), x: 1, y: 32, w: 33, h: 14, color: 'blue' })
  p = addZone(p, { name: L('Sağ modül', 'Right module'), x: 77, y: 32, w: 33, h: 14, color: 'blue' })
  return p
}

/**
 * Mechanism robot: MPM on a 15 A PDH channel feeding the Ethernet switch and Limelight 4, SPARK Flex + NEO Vortex shooter,
 * Kraken X44 intake alone on a CANivore bus (USB to the Systemcore). Zones Shooter, Intake, Kontrol and a note.
 * CAN: Systemcore S0 -> SPARK Flex -> PDH (TERM on); CANivore (term on) -> Kraken X44 -> 120 Ω terminator.
 */
export function mechanismRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Mekanizma robotu: MPM, Limelight, CANivore', 'Mechanism robot: MPM, Limelight, CANivore'))
  b.node('rio', 'systemcore', 4, 2)
  b.node('radio', 'radio', 4, 22)
  b.node('rsl', 'rsl', 24, 22)
  b.node('mpm', 'mpm', 28, 2, { slots: { ch00: 3, ch01: 5 } })
  b.node('sw', 'network_switch', 4, 32, { label: 'Ethernet switch' })
  b.node('civ', 'canivore', 22, 34, { label: 'CANivore', termination: true })
  b.node('bat', 'battery', 4, 54)
  b.node('brk', 'main_breaker', 30, 52)
  b.node('pdh', 'pdh', 50, 10, { termination: true, canId: 1, slots: { ch00: 40, ch01: 30, ch20: 10, ch21: 10, ch22: 15 } })
  b.node('flex', 'spark_flex', 72, 4, { canId: 5, label: 'Shooter SPARK Flex' })
  b.node('vortex', 'neo_vortex', 92, 3, { label: 'Shooter NEO Vortex' })
  b.node('ll', 'limelight_4', 74, 16, { label: 'Limelight' })
  b.node('splice', 'wago_221_412', 70, 24, { label: L('Limelight güç eki', 'Limelight power splice') })
  b.node('x44', 'kraken_x44', 72, 36, { canId: 6, label: 'Intake Kraken X44' })
  b.node('term', 'can_terminator', 98, 38, { label: L('CAN sonlandırıcı', 'CAN terminator') })
  b.main('bat', 'brk', 'pdh')
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 20 })
  b.wire(['pdh', 'ch21_pos'], ['radio', 'pos'], { paired: true, awg: 18 })
  b.wire(['pdh', 'ch22_pos'], ['mpm', 'pos'], { awg: 14 })
  b.wire(['pdh', 'ch22_neg'], ['mpm', 'neg'], { awg: 14 })
  b.wire(['pdh', 'ch00_pos'], ['flex', 'pos'], { paired: true })
  b.wire(['pdh', 'ch01_pos'], ['x44', 'pos'], { paired: true, awg: 10 })
  // MPM outputs: switch on 0 (3 A, 22 AWG), Limelight on 1 (5 A, 20 AWG) through a WAGO 221-412 on the positive lead.
  b.wire(['mpm', 'ch00_pos'], ['sw', 'pos'], { awg: 22 })
  b.wire(['mpm', 'ch00_neg'], ['sw', 'neg'], { awg: 22 })
  b.wire(['mpm', 'ch01_pos'], ['splice', 'p1'], { awg: 20 })
  b.wire(['splice', 'p2'], ['ll', 'pos'], { awg: 20 })
  b.wire(['mpm', 'ch01_neg'], ['ll', 'neg'], { awg: 20 })
  for (const ph of ['a', 'b', 'c']) b.wire(['flex', ph], ['vortex', ph])
  b.wire(['rio', 'ethernet'], ['radio', 'rio'])
  b.wire(['radio', 'aux1'], ['sw', 'eth1'])
  b.wire(['sw', 'eth2'], ['ll', 'ethernet'])
  b.wire(['civ', 'usb'], ['rio', 'usb0'])
  b.rsl('rio', 'rsl')
  b.can('rio', '_s0', 'flex', '_1')
  b.can('flex', '_2', 'pdh', '_1')
  b.can('civ', '', 'x44', '_1')
  b.can('x44', '_2', 'term', '')
  let p = b.p
  p = addZone(p, { name: L('Kontrol', 'Control'), description: L('Systemcore, radyo, MPM, switch, CANivore', 'Systemcore, radio, MPM, switch, CANivore'), x: 1, y: 0, w: 46, h: 50, color: 'slate' })
  p = addZone(p, { name: 'Shooter', description: 'SPARK Flex, NEO Vortex, Limelight', x: 68, y: 0, w: 42, h: 30, color: 'red' })
  p = addZone(p, { name: 'Intake', description: 'Kraken X44', x: 68, y: 33, w: 42, h: 14, color: 'green' })
  p = addNote(p, { text: L('CANivore hattı Systemcore hatlarından ayrıdır: yalnız Intake Kraken X44 orada. Her iki hattın iki ucu da sonlandırılmalı.', 'The CANivore bus is separate from the Systemcore buses: only the intake Kraken X44 is on it. Both ends of each bus must be terminated.'), x: 50, y: 42, w: 16, h: 10, color: 'amber' })
  return p
}

/**
 * Virtual wires as subsystems use them: PDH and Systemcore in the middle, swerve, shooter and intake each in a zone, every
 * wire that leaves a zone virtual. Four drive/steer modules with CANcoders, two shooter Krakens, one intake NEO.
 */
export function virtualRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Sanal kablolu robot', 'Virtual-wire robot'))
  const modules = [['fl', L('Ön sol', 'Front left')], ['fr', L('Ön sağ', 'Front right')], ['bl', L('Arka sol', 'Back left')], ['br', L('Arka sağ', 'Back right')]] as const
  const ch = (n: number) => `ch${String(n).padStart(2, '0')}`
  // PDH channels: the left edge (10-19) faces the swerve zone, the right edge (0-9) the shooter and intake.
  const slots = Object.fromEntries([...[0, 1, 2, 10, 11, 12, 13, 14, 15, 16, 17].map(n => [ch(n), 40]), ...[18, 19, 20, 21, 22, 23].map(n => [ch(n), 10])])
  b.node('pdh', 'pdh', 76, 30, { termination: true, canId: 1, slots })
  b.node('rio', 'systemcore', 74, 0)
  b.node('radio', 'radio', 104, 70)
  b.node('rsl', 'rsl', 126, 70)
  b.node('bat', 'battery', 50, 88)
  b.node('brk', 'main_breaker', 82, 84)
  modules.forEach(([k, name], i) => {
    const y = 4 + 20 * i
    b.node(`${k}_drive`, 'kraken_x60', 0, y, { canId: 11 + 10 * i, label: L(`${name} sürüş`, `${name} drive`) })
    b.node(`${k}_steer`, 'kraken_x60', 23, y, { canId: 12 + 10 * i, label: L(`${name} dönüş`, `${name} steer`) })
    b.node(`${k}_cc`, 'cancoder', 45, y + 3, { canId: 13 + 10 * i, label: L(`${name} enkoder`, `${name} encoder`) })
  })
  b.node('sh_top', 'kraken_x60', 122, 4, { canId: 51, label: L('Shooter üst', 'Shooter top') })
  b.node('sh_bot', 'kraken_x60', 144, 4, { canId: 52, label: L('Shooter alt', 'Shooter bottom') })
  b.node('in_sm', 'spark_max', 122, 34, { canId: 53, label: L('Intake sürücü', 'Intake controller') })
  b.node('in_neo', 'neo', 142, 32, { label: L('Intake motoru', 'Intake motor') })

  b.main('bat', 'brk', 'pdh')
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 20 })
  b.wire(['pdh', 'ch21_pos'], ['radio', 'pos'], { paired: true, awg: 18 })
  b.wire(['rio', 'ethernet'], ['radio', 'rio'])
  b.rsl('rio', 'rsl')
  modules.forEach(([k], i) => {
    b.wire(['pdh', `${ch(10 + 2 * i)}_pos`], [`${k}_drive`, 'pos'], { paired: true })
    b.wire(['pdh', `${ch(11 + 2 * i)}_pos`], [`${k}_steer`, 'pos'], { paired: true })
    b.wire(['pdh', `${ch([18, 19, 22, 23][i]!)}_pos`], [`${k}_cc`, 'pos'], { paired: true, awg: 18 })
  })
  b.wire(['pdh', 'ch00_pos'], ['sh_top', 'pos'], { paired: true })
  b.wire(['pdh', 'ch01_pos'], ['sh_bot', 'pos'], { paired: true })
  b.wire(['pdh', 'ch02_pos'], ['in_sm', 'pos'], { paired: true })
  for (const ph of ['a', 'b', 'c']) b.wire(['in_sm', ph], ['in_neo', ph])
  // CAN: Systemcore S0 -> shooter -> intake -> the four modules -> PDH (terminated).
  b.can('rio', '_s0', 'sh_top', '_1')
  b.can('sh_top', '_2', 'sh_bot', '_1')
  b.can('sh_bot', '_2', 'in_sm', '_1')
  let last = 'in_sm'
  for (const [k] of modules) {
    b.can(last, '_2', `${k}_drive`, '_1')
    b.can(`${k}_drive`, '_2', `${k}_steer`, '_1')
    b.can(`${k}_steer`, '_2', `${k}_cc`, '_1')
    last = `${k}_cc`
  }
  b.can(last, '_2', 'pdh', '_1')

  let p = b.p
  p = addZone(p, { name: 'Swerve', description: L('Dört modül: sürüş, dönüş, CANcoder', 'Four modules: drive, steer, CANcoder'), x: -8, y: -1, w: 65, h: 84, color: 'blue' })
  p = addZone(p, { name: 'Shooter', description: L('İki Kraken X60', 'Two Kraken X60'), x: 112, y: -1, w: 50, h: 20, color: 'red' })
  p = addZone(p, { name: 'Intake', description: 'SPARK MAX + NEO', x: 112, y: 27, w: 48, h: 22, color: 'green' })
  p = addNote(p, { text: L('Alan dışına çıkan kablolar sanal: etikete çift tıkla, karşı uca git.', 'Wires leaving a zone are virtual: double-click a tag to jump to the other end.'), x: 112, y: 54, w: 28, h: 14 })
  for (const z of p.zones!) p = setVirtual(p, outgoingWires(p, nodesInZone(p, z.id)).map(w => w.id), true)
  return p
}

/**
 * Systemcore competition robot: four Kraken X60 drive, two Kraken X44 shooter with a CANrange, Talon FXS + Minion arm with
 * an encoder and two limit switches, SPARK MAX + NEO intake with a break beam and an MZ80, a CANdle with an LED strip,
 * Limelight 4 and Pigeon 2. One CAN chain on S0; every wire that leaves a zone is virtual.
 */
export function competitionRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Systemcore yarışma robotu', 'Systemcore competition robot'))
  const slots = { ...Object.fromEntries(['00', '01', '02', '03', '10', '11', '12', '13'].map(n => [`ch${n}`, 40])),
    ...Object.fromEntries(['07', '08', '09', '20', '21', '23'].map(n => [`ch${n}`, 10])) }
  // Middle: power and control.
  b.node('pdh', 'pdh', 56, 34, { termination: true, canId: 1, slots })
  b.node('sc', 'systemcore', 50, 6)
  b.node('radio', 'radio', 78, 4)
  b.node('rsl', 'rsl', 51, 20)
  b.node('ll', 'limelight_4', 80, 22, { label: 'Limelight 4' })
  b.node('pg', 'pigeon2', 38, 22, { canId: 50, label: L('Jiroskop', 'Gyro') })
  b.node('vrm', 'vrm', 80, 44)
  b.node('bat', 'battery', 20, 74)
  b.node('brk', 'main_breaker', 46, 70)
  // Drivetrain.
  const drive = [['lf', L('Sol ön', 'Front left'), 0, 30], ['lb', L('Sol arka', 'Back left'), 0, 48],
    ['rb', L('Sağ arka', 'Back right'), 14, 48], ['rf', L('Sağ ön', 'Front right'), 14, 30]] as const
  drive.forEach(([k, name, x, y], i) => b.node(k, 'kraken_x60', x, y, { canId: 11 + i, label: L(`${name} sürüş`, `${name} drive`) }))
  // Shooter.
  b.node('sh_top', 'kraken_x44', 108, 4, { canId: 21, label: L('Shooter üst', 'Shooter top') })
  b.node('sh_bot', 'kraken_x44', 122, 4, { canId: 22, label: L('Shooter alt', 'Shooter bottom') })
  b.node('range', 'canrange', 115, 15, { canId: 23, label: 'CANrange' })
  // Arm.
  b.node('fxs', 'talon_fxs', 108, 38, { canId: 41, label: L('Kol sürücüsü', 'Arm controller') })
  b.node('minion', 'minion', 126, 38, { rotation: 180, label: L('Kol motoru', 'Arm motor') })
  b.node('enc', 'through_bore_encoder', 108, 52, { label: L('Kol enkoderi', 'Arm encoder') })
  b.node('mag', 'rev_magnetic_limit', 126, 51, { label: L('Alt limit (manyetik)', 'Bottom limit (magnetic)') })
  b.node('lim', 'limit_switch', 127, 60, { label: L('Üst limit', 'Top limit') })
  // Intake.
  b.node('in_sm', 'spark_max', 108, 76, { canId: 31, label: L('Intake sürücü', 'Intake controller') })
  b.node('in_neo', 'neo', 126, 74, { rotation: 180, label: L('Intake motoru', 'Intake motor') })
  b.node('beam', 'ir_break_beam', 108, 87, { label: 'Break beam' })
  b.node('mz', 'mz80', 126, 88, { label: 'MZ80' })
  // Lights.
  b.node('candle', 'candle', 80, 76, { canId: 51, label: 'CANdle' })
  b.node('strip', 'led_strip', 80, 92, { label: L('LED şerit', 'LED strip') })

  b.main('bat', 'brk', 'pdh')
  const x = (id: string, port: string) => b.pin(id, port)[0], y = (id: string, port: string) => b.pin(id, port)[1]
  // Left of the PDH: the Systemcore (round its left, in from the top) and the gyro. Right: camera, radio and VRM, each lead
  // turning up outside the one above it.
  for (const [side, col, row] of [['pos', 47, 4.6], ['neg', 47.7, 5.2]] as const)
    b.wire(['pdh', `ch20_${side}`], ['sc', side], { awg: 20, via: [[col, y('pdh', `ch20_${side}`)], [col, row], [x('sc', side), row]] })
  for (const side of ['pos', 'neg'] as const) {
    b.wire(['pdh', `ch21_${side}`], ['pg', side], { awg: 18, via: [[x('pg', side), y('pdh', `ch21_${side}`)]] })
    b.wire(['pdh', `ch07_${side}`], ['vrm', side], { awg: 18, via: [[x('vrm', side), y('pdh', `ch07_${side}`)]] })
  }
  for (const [ch, id, cols] of [['ch09', 'll', [91.6, 92.3]], ['ch08', 'radio', [94, 94.7]]] as const) (['pos', 'neg'] as const).forEach((side, i) =>
    b.wire(['pdh', `${ch}_${side}`], [id, side], { awg: 18, via: [[cols[i]!, y('pdh', `${ch}_${side}`)], [cols[i]!, y(id, side)]] }))
  b.wire(['pdh', 'ch23_pos'], ['candle', 'pos'], { paired: true, awg: 18 })
  const motors = [['ch10', 'lf'], ['ch11', 'lb'], ['ch12', 'rb'], ['ch13', 'rf'], ['ch00', 'sh_top'], ['ch01', 'sh_bot'], ['ch02', 'fxs'], ['ch03', 'in_sm']] as const
  for (const [ch, id] of motors) b.wire(['pdh', `${ch}_pos`], [id, 'pos'], { paired: true })
  b.phases('fxs', 'minion')
  b.phases('in_sm', 'in_neo')
  b.wire(['fxs', 'jst'], ['minion', 'jst'])
  b.wire(['sc', 'ethernet'], ['radio', 'rio'], { via: [[75.5, y('sc', 'ethernet')], [75.5, 13.5], [92.4, 13.5], [92.4, y('radio', 'rio')]] })
  b.wire(['ll', 'ethernet'], ['radio', 'aux1'], { via: [[x('ll', 'ethernet'), 30.5], [77, 30.5], [77, y('radio', 'aux1')]] })
  b.rsl('sc', 'rsl')
  // VRM: CANrange on 12 V, MZ80 and the break beam emitter on 5 V.
  const vrm = (out: string, to: string, pos = 'pos', neg = 'neg', pair = '') => {
    b.wire(['vrm', `${out}_pos${pair}`], [to, pos], { awg: 22 })
    b.wire(['vrm', `${out}_neg${pair}`], [to, neg], { awg: 22 })
  }
  vrm('out_12v_2a', 'range')
  vrm('out_5v_2a', 'mz')
  vrm('out_5v_2a', 'beam', 'tx_pos', 'tx_neg', '_2')
  // Smart I/O: signal, then 3.3 V and ground on the same header.
  const io = (n: number, id: string, signal: string, neg = 'neg', pos?: string) => {
    b.wire(['sc', `io${n}`], [id, signal])
    b.wire(['sc', `io${n}_gnd`], [id, neg])
    if (pos) b.wire(['sc', `io${n}_3v3`], [id, pos])
  }
  io(0, 'enc', 'abs', 'neg', 'pos')
  io(1, 'mag', 'out', 'neg', 'pos')
  io(2, 'lim', 'no', 'com')
  io(3, 'beam', 'out', 'neg', 'pos')
  b.wire(['sc', 'io4'], ['mz', 'out'])
  // LED strip: 5 V, data and ground all from the CANdle.
  b.wire(['candle', 'out_5v_pos'], ['strip', 'pos'])
  b.wire(['candle', 'dout'], ['strip', 'din'])
  b.wire(['candle', 'out_5v_neg'], ['strip', 'neg'])
  // CAN S0: Systemcore (120 ohm inside) -> gyro -> drive -> CANdle -> shooter -> CANrange -> arm -> intake -> PDH (terminated).
  b.wire(['sc', 'can_h_s0'], ['pg', 'can_h_1'], { via: [[57.3, y('sc', 'can_h_s0')], [57.3, 4], [45.6, 4], [45.6, 30.2], [x('pg', 'can_h_1'), 30.2]] })
  b.wire(['sc', 'can_l_s0'], ['pg', 'can_l_1'], { via: [[x('sc', 'can_l_s0'), 3.4], [45, 3.4], [45, 29.6], [x('pg', 'can_l_1'), 29.6]] })
  let last: [string, string] = ['pg', '_2']
  for (const [id, into, out] of [...drive.map(([k]) => [k, '_1', '_2'] as const), ['candle', '_1', '_2'],
    ['sh_top', '_1', '_2'], ['sh_bot', '_1', '_2'], ['range', '', ''], ['fxs', '', ''], ['in_sm', '_1', '_2'], ['pdh', '_1', '_2']] as const) {
    b.can(last[0], last[1], id, into)
    last = [id, out]
  }

  let p = b.p
  p = addZone(p, { name: L('Sürüş', 'Drivetrain'), description: L('Dört Kraken X60', 'Four Kraken X60'), x: -6, y: 26, w: 34, h: 36, color: 'blue' })
  p = addZone(p, { name: 'Shooter', description: L('İki Kraken X44 ve CANrange', 'Two Kraken X44 and a CANrange'), x: 102, y: -2, w: 34, h: 28, color: 'red' })
  p = addZone(p, { name: L('Kol', 'Arm'), description: L('Talon FXS + Minion, enkoder ve iki limit anahtarı', 'Talon FXS + Minion, encoder and two limit switches'), x: 102, y: 32, w: 38, h: 34, color: 'violet' })
  p = addZone(p, { name: 'Intake', description: L('SPARK MAX + NEO, break beam ve MZ80', 'SPARK MAX + NEO, break beam and MZ80'), x: 102, y: 70, w: 40, h: 26, color: 'green' })
  p = addZone(p, { name: L('Işıklar', 'Lights'), description: L('CANdle ve şerit', 'CANdle and strip'), x: 76, y: 71, w: 20, h: 27, color: 'amber' })
  p = addNote(p, { text: L('Alan dışına çıkan kablolar sanal: etikete çift tıkla, karşı uca git. CAN tek zincir: Systemcore S0 ile başlar, PDH\'de biter.', 'Wires leaving a zone are virtual: double-click a tag to jump to the other end. CAN is one chain: it starts at Systemcore S0 and ends at the PDH.'), x: -6, y: 4, w: 24, h: 12 })
  p = addNote(p, { text: L('Smart I/O 3,3V verir: MZ80 ve break beam vericisi 5V\'u VRM\'den alır. LED şeridi CANdle besler ve sürer.', 'Smart I/O supplies 3.3 V: the MZ80 and the break beam emitter get 5 V from the VRM. The CANdle feeds and drives the LED strip.'), x: -6, y: 66, w: 24, h: 10, color: 'cyan' })
  for (const z of p.zones!) p = setVirtual(p, outgoingWires(p, nodesInZone(p, z.id)).map(w => w.id), true)
  return p
}
/**
 * Multi-bus Systemcore robot: all five CAN buses in use, each with its own CAN H colour (canBus.ts). S0 the drivetrain
 * (gyro, four Kraken X60) ending at the PDH, S1 a two-Kraken X44 shooter with a CANrange, S2 a two-Kraken X60 elevator
 * with a CANcoder, S3 a SPARK MAX + NEO intake, S4 a CANdle with an LED strip; S1-S4 each end at a 120 ohm terminator.
 * Every CAN wire is drawn, each bus in its own lane from the Systemcore; the other wires that leave a zone are virtual.
 */
export function multiBusRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Çok hatlı Systemcore robotu', 'Multi-bus Systemcore robot'))
  const slots = { ...Object.fromEntries(['00', '01', '02', '03', '04', '10', '11', '12', '13'].map(n => [`ch${n}`, 40])),
    ...Object.fromEntries(['15', '20', '21', '22', '23'].map(n => [`ch${n}`, 10])) }
  // Control, with the five bus lanes above it.
  b.node('sc', 'systemcore', 62, 35)
  b.node('rsl', 'rsl', 63, 49)
  b.node('radio', 'radio', 90, 38)
  // Power: the battery sits right of the PDH, so the main leads come in from the right and CAN from the left.
  b.node('pdh', 'pdh', 30, 64, { termination: true, canId: 1, slots })
  b.node('vrm', 'vrm', 14, 74)
  b.node('bat', 'battery', 52, 82)
  b.node('brk', 'main_breaker', 78, 78)
  // S0: drivetrain.
  const drive = [['lf', L('Sol ön', 'Front left'), 0], ['lb', L('Sol arka', 'Back left'), 11],
    ['rb', L('Sağ arka', 'Back right'), 22], ['rf', L('Sağ ön', 'Front right'), 33]] as const
  drive.forEach(([k, name, col], i) => b.node(k, 'kraken_x60', col, 41, { canId: 11 + i, label: L(`${name} sürüş`, `${name} drive`) }))
  b.node('pg', 'pigeon2', 44, 43, { canId: 50, label: L('Jiroskop', 'Gyro') })
  // S1: shooter.
  b.node('sh_top', 'kraken_x44', 16, 5, { canId: 21, label: L('Shooter üst', 'Shooter top') })
  b.node('sh_bot', 'kraken_x44', 25, 5, { canId: 22, label: L('Shooter alt', 'Shooter bottom') })
  b.node('range', 'canrange', 34, 7, { canId: 23, label: 'CANrange' })
  b.node('t1', 'can_terminator', 41, 13)
  // S2: elevator.
  b.node('el_l', 'kraken_x60', 54, 4, { canId: 31, label: L('Asansör sol', 'Elevator left') })
  b.node('el_r', 'kraken_x60', 65, 4, { canId: 32, label: L('Asansör sağ', 'Elevator right') })
  b.node('enc', 'cancoder', 76, 9, { canId: 33, label: L('Asansör CANcoder', 'Elevator CANcoder') })
  b.node('t2', 'can_terminator', 82, 13)
  // S3: intake.
  b.node('in_sm', 'spark_max', 94, 8, { canId: 41, label: L('Intake sürücü', 'Intake controller') })
  b.node('in_neo', 'neo', 110, 6, { rotation: 180, label: L('Intake motoru', 'Intake motor') })
  b.node('t3', 'can_terminator', 96, 3)
  // S4: lights.
  b.node('candle', 'candle', 133, 6, { canId: 51, label: 'CANdle' })
  b.node('strip', 'led_strip', 145, 6, { label: L('LED şerit', 'LED strip') })
  b.node('t4', 'can_terminator', 143, 13)

  const x = (id: string, port: string) => b.pin(id, port)[0], y = (id: string, port: string) => b.pin(id, port)[1]
  b.wire(['bat', 'pos'], ['brk', 'batt'])
  b.wire(['brk', 'aux'], ['pdh', 'main_pos'], { via: [[x('brk', 'aux'), 95], [x('pdh', 'main_pos'), 95]] })
  b.wire(['bat', 'neg'], ['pdh', 'main_neg'], { via: [[76.5, y('bat', 'neg')], [76.5, 94.4], [x('pdh', 'main_neg'), 94.4]] })
  b.wire(['pdh', 'ch20_pos'], ['sc', 'pos'], { paired: true, awg: 20 })
  for (const [ch, id] of [['ch21', 'pg'], ['ch22', 'radio'], ['ch23', 'candle'], ['ch15', 'vrm']] as const)
    b.wire(['pdh', `${ch}_pos`], [id, 'pos'], { paired: true, awg: 18 })
  const motors = [['ch10', 'lf'], ['ch11', 'lb'], ['ch12', 'rb'], ['ch13', 'rf'], ['ch00', 'sh_top'], ['ch01', 'sh_bot'], ['ch02', 'el_l'], ['ch03', 'el_r'], ['ch04', 'in_sm']] as const
  for (const [ch, id] of motors) b.wire(['pdh', `${ch}_pos`], [id, 'pos'], { paired: true })
  b.phases('in_sm', 'in_neo')
  b.wire(['sc', 'ethernet'], ['radio', 'rio'], { via: [[87.5, y('sc', 'ethernet')], [87.5, 46.5], [104.4, 46.5], [104.4, y('radio', 'rio')]] })
  b.rsl('sc', 'rsl')
  // VRM: the CANrange and the CANcoder on its two 12 V / 2 A outputs.
  for (const [to, pair] of [['range', ''], ['enc', '_2']] as const) for (const side of ['pos', 'neg'] as const)
    b.wire(['vrm', `out_12v_2a_${side}${pair}`], [to, side], { awg: 22 })
  b.wire(['candle', 'out_5v_pos'], ['strip', 'pos'])
  b.wire(['candle', 'dout'], ['strip', 'din'])
  b.wire(['candle', 'out_5v_neg'], ['strip', 'neg'])

  // The five buses leave the Systemcore's top edge, each pair in its own rows so no two buses cross. A bus port has L
  // above H: H steps half a cell aside (`step`) before it turns up. Rows, from the top: S2 and S3, S1 and S4, S0.
  const lane = (n: number, to: string, into: string, step: number, rowH: number, rowL: number, end: (s: 'h' | 'l', row: number) => Pt[]) => {
    const col = x('sc', `can_l_s${n}`)
    b.wire(['sc', `can_h_s${n}`], [to, `can_h${into}`], { via: [[col + step, y('sc', `can_h_s${n}`)], [col + step, rowH], ...end('h', rowH)] })
    b.wire(['sc', `can_l_s${n}`], [to, `can_l${into}`], { via: [[col, rowL], ...end('l', rowL)] })
  }
  /** Into pins on a part's lower edge: along the row to the pin's column. */
  const under = (to: string, into: string) => (s: 'h' | 'l', row: number): Pt[] => [[x(to, `can_${s}${into}`), row]]
  // S0: round the Systemcore's left, under the gyro, along the drive motors and down to the PDH (TERM on).
  lane(0, 'pg', '_1', -0.5, 29.2, 28.6, (s, row) => (s === 'h' ? [[56, row], [56, 52.6], [x('pg', 'can_h_1'), 52.6]] : [[55.4, row], [55.4, 52], [x('pg', 'can_l_1'), 52]]))
  let last: [string, string] = ['pg', '_2']
  for (const id of ['rf', 'rb', 'lb', 'lf']) { b.can(last[0], last[1], id, '_1'); last = [id, '_2'] }
  for (const [s, row] of [['h', 93.6], ['l', 93]] as const)
    b.wire(['lf', `can_${s}_2`], ['pdh', `can_${s}_1`], { via: [[x('lf', `can_${s}_2`), row], [x('pdh', `can_${s}_1`), row]] })
  // S1: shooter -> CANrange -> terminator.
  lane(1, 'sh_top', '_1', -0.5, 27.2, 26.6, under('sh_top', '_1'))
  b.can('sh_top', '_2', 'sh_bot', '_1')
  b.can('sh_bot', '_2', 'range', '')
  b.can('range', '', 't1', '')
  // S2: elevator -> CANcoder -> terminator.
  lane(2, 'el_l', '_1', -0.5, 25.2, 24.6, under('el_l', '_1'))
  b.can('el_l', '_2', 'el_r', '_1')
  b.can('el_r', '_2', 'enc', '_1')
  b.can('enc', '_2', 't2', '')
  // S3: the SPARK MAX has its CAN pins on its left side, L above H: H steps right at the Systemcore so the pair arrives untwisted.
  lane(3, 'in_sm', '_1', 0.5, 25.2, 24.6, (s, row) => { const col = s === 'h' ? 92.4 : 91.8; return [[col, row], [col, y('in_sm', `can_${s}_1`)]] })
  for (const [s, col] of [['h', 92.9], ['l', 93.4]] as const)
    b.wire(['in_sm', `can_${s}_2`], ['t3', `can_${s}`], { via: [[col, y('in_sm', `can_${s}_2`)], [col, y('t3', `can_${s}`)]] })
  // S4: CANdle -> terminator.
  lane(4, 'candle', '_1', -0.5, 26.6, 27.2, under('candle', '_1'))
  b.can('candle', '_2', 't4', '')

  let p = b.p
  p = addZone(p, { name: L('Sürüş · S0', 'Drivetrain · S0'), description: L('Jiroskop ve dört Kraken X60; hat PDH\'de biter', 'Gyro and four Kraken X60; the bus ends at the PDH'), x: -6, y: 36, w: 59, h: 22, color: 'amber' })
  p = addZone(p, { name: 'Shooter · S1', description: L('İki Kraken X44 ve CANrange', 'Two Kraken X44 and a CANrange'), x: 12, y: -2, w: 34, h: 24, color: 'orange' })
  p = addZone(p, { name: L('Asansör · S2', 'Elevator · S2'), description: L('İki Kraken X60 ve CANcoder', 'Two Kraken X60 and a CANcoder'), x: 50, y: -2, w: 36, h: 24, color: 'red' })
  p = addZone(p, { name: 'Intake · S3', description: 'SPARK MAX + NEO', x: 90, y: -2, w: 36, h: 24, color: 'violet' })
  p = addZone(p, { name: L('Işıklar · S4', 'Lights · S4'), description: L('CANdle ve LED şerit', 'CANdle and LED strip'), x: 130, y: -2, w: 28, h: 24, color: 'cyan' })
  p = addZone(p, { name: L('Kontrol', 'Control'), description: L('Systemcore, radyo ve RSL', 'Systemcore, radio and RSL'), x: 58, y: 31, w: 52, h: 27, color: 'slate' })
  p = addZone(p, { name: L('Güç', 'Power'), description: L('Akü, ana şalter, PDH ve VRM', 'Battery, main breaker, PDH and VRM'), x: 8, y: 60, w: 82, h: 38, color: 'green' })
  p = addNote(p, { text: L('Beş CAN hattı, beş renk: S0 sarı, S1 turuncu, S2 pembe, S3 mor, S4 açık mavi. CAN L hepsinde yeşil. Rengi değiştirmek için bir CAN H kablosuna tıkla.', 'Five CAN buses, five colours: S0 yellow, S1 orange, S2 pink, S3 purple, S4 light blue. CAN L is green on all of them. Click a CAN H wire to change its colour.'), x: 94, y: 62, w: 20, h: 18 })
  p = addNote(p, { text: L('Systemcore her hattın bir ucunu kendi içinde sonlandırır. Öbür uca 120 Ω gerekir: S0\'da PDH\'nin TERM anahtarı, diğerlerinde sonlandırıcı.', 'The Systemcore terminates one end of every bus inside. The far end needs 120 Ω: the TERM switch of the PDH on S0, a terminator on the others.'), x: 116, y: 62, w: 20, h: 18, color: 'cyan' })
  p = addNote(p, { text: L('Alan dışına çıkan güç kabloları sanal: etikete çift tıkla, karşı uca git. CAN kablolarının hepsi çizili.', 'Power wires that leave a zone are virtual: double-click a tag to jump to the other end. Every CAN wire is drawn.'), x: 138, y: 62, w: 20, h: 18, color: 'green' })
  const isCan = (w: Project['wires'][number]) => w.from[1].startsWith('can_')
  for (const z of p.zones!) p = setVirtual(p, outgoingWires(p, nodesInZone(p, z.id)).filter(w => !isCan(w)).map(w => w.id), true)
  return paintBuses(p)
}
