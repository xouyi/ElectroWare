// Three realistic projects used by the guide tests (and saved under examples/ by scripts/build-examples.ts): a kitbot tank drive, a swerve
// corner pair with a VRM, and a mechanism robot with an MPM, a CANivore and Ethernet. Each validates clean.
import { translator } from '../i18n'
import type { Lang } from '../i18n'
import { addNote, addWire, addZone, emptyProject } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'

interface Opts { paired?: boolean; awg?: number; color?: string }

/** Small builder: `node` places a part, `wire` adds a wire (and its pair) and throws when the project refuses it. */
function builder(lang: Lang, name: string) {
  let p: Project = { ...emptyProject(lang), name }
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}) => {
    p = { ...p, nodes: [...p.nodes, { id, device, x, y, rotation: 0, ...extra }] }
  }
  const wire = (a: PortRef, b: PortRef, o: Opts = {}) => {
    const before = p.wires.length
    p = addWire(p, a, b, o.paired ?? false)
    if (p.wires.length === before) throw new Error(`guideSchematics: ${a.join('.')} -> ${b.join('.')} refused`)
    p = { ...p, wires: p.wires.map((w, i) => (i < before ? w : { ...w, ...(o.awg ? { awg: o.awg } : {}), ...(o.color ? { color: o.color } : {}) })) }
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
  /** roboRIO RSL: S to Lb, GND to N, La-Lb jumper (R709). */
  const rsl = (rio: string, lamp: string) => {
    wire([rio, 'rsl_s'], [lamp, 'lb'])
    wire([rio, 'rsl_gnd'], [lamp, 'n'])
    wire([lamp, 'la'], [lamp, 'lb'])
  }
  return { get p() { return p }, set p(v: Project) { p = v }, node, wire, can, main, rsl }
}

/** Kitbot: tank drive, four SPARK MAX + NEO, CAN chain ending at the PDH TERM switch, one WAGO 221-612 splice. */
export function kitbotRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Kitbot tank sürüş', 'Kitbot tank drive'))
  b.node('rio', 'roborio', 4, 2)
  b.node('radio', 'radio', 4, 22)
  b.node('rsl', 'rsl', 24, 22)
  b.node('bat', 'battery', 4, 44)
  b.node('brk', 'main_breaker', 30, 40)
  b.node('pdh', 'pdh', 40, 4, { termination: true, canId: 1, slots: { ch00: 40, ch01: 40, ch02: 40, ch03: 40, ch20: 10, ch21: 10 } })
  const drives = [['lf', L('Sol ön', 'Front left')], ['lb', L('Sol arka', 'Back left')], ['rf', L('Sağ ön', 'Front right')], ['rb', L('Sağ arka', 'Back right')]] as const
  drives.forEach(([k, name], i) => {
    b.node(`${k}_sm`, 'spark_max', 62, 2 + 9 * i, { canId: 1 + i, label: `${name} SPARK MAX` })
    b.node(`${k}_neo`, 'neo', 78, 0 + 9 * i, { label: `${name} NEO` })
  })
  b.node('splice', 'wago_221_612', 56, 38, { label: L('Sağ arka güç eki', 'Back right power splice') })
  b.main('bat', 'brk', 'pdh')
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 18 })
  b.wire(['pdh', 'ch21_pos'], ['radio', 'pos'], { paired: true, awg: 18 })
  drives.forEach(([k], i) => {
    if (k === 'rb') return
    b.wire(['pdh', `ch0${i}_pos`], [`${k}_sm`, 'pos'], { paired: true })
  })
  // Rear right: the positive lead is extended through a WAGO 221-612 (20-10 AWG, 41 A), the negative runs straight.
  b.wire(['pdh', 'ch03_pos'], ['splice', 'p1'])
  b.wire(['splice', 'p2'], ['rb_sm', 'pos'])
  b.wire(['pdh', 'ch03_neg'], ['rb_sm', 'neg'])
  for (const [k] of drives) for (const ph of ['a', 'b', 'c']) b.wire([`${k}_sm`, ph], [`${k}_neo`, ph])
  b.wire(['rio', 'ethernet'], ['radio', 'rio'])
  b.rsl('rio', 'rsl')
  // CAN: roboRIO -> LF -> LB -> RF -> RB -> PDH (TERM on).
  b.can('rio', '', 'lf_sm', '_1')
  b.can('lf_sm', '_2', 'lb_sm', '_1')
  b.can('lb_sm', '_2', 'rf_sm', '_1')
  b.can('rf_sm', '_2', 'rb_sm', '_1')
  b.can('rb_sm', '_2', 'pdh', '_1')
  return b.p
}

/**
 * Swerve corner pair: front left and front right modules (drive + steer Kraken X60, CANcoder), Pigeon 2, VRM on a 10 A
 * low-current channel feeding the Pigeon and CANcoders (12 V) and a second encoder (5 V), a through-bore encoder 3-wire on
 * DIO 0. CAN: roboRIO -> FL -> FR -> PDH (TERM off, mid-chain) -> Pigeon -> 120 Ω terminator.
 */
export function swervePairRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Swerve çift modül ve VRM', 'Swerve module pair and VRM'))
  b.node('rio', 'roborio', 40, 2)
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
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 18 })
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
  // Through-bore encoder 3-wire on DIO 0 (S, 5V, GND); the second encoder gives only its signal to DIO 1.
  b.wire(['rio', 'dio0'], ['enc1', 'abs'], { awg: 22 })
  b.wire(['rio', 'dio0_5v'], ['enc1', 'pos'], { awg: 22 })
  b.wire(['rio', 'dio0_gnd'], ['enc1', 'neg'], { awg: 22 })
  b.wire(['rio', 'dio1'], ['enc2', 'abs'], { awg: 22 })
  b.wire(['rio', 'ethernet'], ['radio', 'rio'])
  b.rsl('rio', 'rsl')
  // CAN: roboRIO -> FL drive -> FL steer -> FL CANcoder -> FR drive -> FR steer -> FR CANcoder -> PDH -> Pigeon -> terminator.
  b.can('rio', '', 'fl_drive', '_1')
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
 * Kraken X44 intake alone on a CANivore bus (USB to the roboRIO). Zones Shooter, Intake, Kontrol and a note.
 * CAN: roboRIO -> SPARK Flex -> PDH (TERM on); CANivore (term on) -> Kraken X44 -> 120 Ω terminator.
 */
export function mechanismRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const b = builder(lang, L('Mekanizma robotu: MPM, Limelight, CANivore', 'Mechanism robot: MPM, Limelight, CANivore'))
  b.node('rio', 'roborio', 4, 2)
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
  b.wire(['pdh', 'ch20_pos'], ['rio', 'pos'], { paired: true, awg: 18 })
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
  b.wire(['civ', 'usb'], ['rio', 'usb'])
  b.rsl('rio', 'rsl')
  b.can('rio', '', 'flex', '_1')
  b.can('flex', '_2', 'pdh', '_1')
  b.can('civ', '', 'x44', '_1')
  b.can('x44', '_2', 'term', '')
  let p = b.p
  p = addZone(p, { name: L('Kontrol', 'Control'), description: L('roboRIO, radyo, MPM, switch, CANivore', 'roboRIO, radio, MPM, switch, CANivore'), x: 1, y: 0, w: 46, h: 50, color: 'slate' })
  p = addZone(p, { name: 'Shooter', description: 'SPARK Flex, NEO Vortex, Limelight', x: 68, y: 0, w: 42, h: 30, color: 'red' })
  p = addZone(p, { name: 'Intake', description: 'Kraken X44', x: 68, y: 33, w: 42, h: 14, color: 'green' })
  p = addNote(p, { text: L('CANivore hattı roboRIO hattından ayrıdır: yalnız Intake Kraken X44 orada. Her iki hattın iki ucu da sonlandırılmalı.', 'The CANivore bus is separate from the roboRIO bus: only the intake Kraken X44 is on it. Both ends of each bus must be terminated.'), x: 50, y: 42, w: 16, h: 10, color: 'amber' })
  return p
}
