import { translator } from '../i18n'
import type { Lang } from '../i18n'
import { addWire, emptyProject } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'

/**
 * The reference robot with a Systemcore in place of the roboRIO: battery, main breaker, PDH, Systemcore, radio, RSL,
 * Kraken X60, SPARK MAX + NEO on CAN bus S0 and a Through Bore Encoder on Smart I/O 0. No wire has corners, so the
 * router lays them out.
 */
export function systemcoreRobot(lang: Lang = 'tr'): Project {
  const L = translator(lang)
  const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
    ({ id, device, x, y, rotation: 0, ...extra })
  let p: Project = {
    ...emptyProject(lang),
    name: L('Systemcore robotu (2027 önizlemesi)', 'Systemcore robot (2027 preview)'),
    ruleset: '2027',
    nodes: [
      node('sc', 'systemcore', 10, 8),
      node('enc', 'through_bore_encoder', 0, 24, { label: L('Kol enkoderi', 'Arm encoder') }),
      node('rsl', 'rsl', 12, 24),
      node('radio', 'radio', 28, 24),
      node('bat', 'battery', 4, 44),
      node('brk', 'main_breaker', 34, 44),
      node('pdh', 'pdh', 50, 14, { termination: true, canId: 1, slots: { ch00: 40, ch01: 40, ch20: 10, ch21: 10 } }),
      node('kr1', 'kraken_x60', 80, 4, { canId: 10, label: L('Sol motor', 'Left motor') }),
      node('sm1', 'spark_max', 80, 32, { canId: 11, label: L('Kol sürücüsü', 'Arm controller') }),
      node('neo1', 'neo', 96, 30, { label: L('Kol motoru', 'Arm motor') }),
    ],
  }
  const wire = (a: PortRef, b: PortRef, paired = false) => { p = addWire(p, a, b, paired) }
  wire(['bat', 'pos'], ['brk', 'batt'])
  wire(['brk', 'aux'], ['pdh', 'main_pos'])
  wire(['bat', 'neg'], ['pdh', 'main_neg'])
  wire(['pdh', 'ch20_pos'], ['sc', 'pos'], true)
  wire(['pdh', 'ch21_pos'], ['radio', 'pos'], true)
  wire(['pdh', 'ch00_pos'], ['kr1', 'pos'], true)
  wire(['pdh', 'ch01_pos'], ['sm1', 'pos'], true)
  wire(['sc', 'ethernet'], ['radio', 'rio'])
  wire(['sc', 'rsl_s'], ['rsl', 'lb'])
  wire(['sc', 'rsl_gnd'], ['rsl', 'n'])
  wire(['rsl', 'la'], ['rsl', 'lb'])
  wire(['sc', 'io0'], ['enc', 'abs'])
  wire(['sc', 'io0_3v3'], ['enc', 'pos'])
  wire(['sc', 'io0_gnd'], ['enc', 'neg'])
  for (const ph of ['a', 'b', 'c']) wire(['sm1', ph], ['neo1', ph])
  // CAN bus S0: Systemcore (120 ohm inside) -> Kraken -> SPARK MAX -> PDH (terminated).
  for (const s of ['h', 'l']) {
    wire(['sc', `can_${s}_s0`], ['kr1', `can_${s}_1`])
    wire(['kr1', `can_${s}_2`], ['sm1', `can_${s}_1`])
    wire(['sm1', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  // Sensor leads are signal-level and the cable sheet uses 22 AWG for them.
  return { ...p, wires: p.wires.map(w => ([w.from, w.to].some(r => r[0] === 'enc') ? { ...w, awg: 22 } : w)) }
}
