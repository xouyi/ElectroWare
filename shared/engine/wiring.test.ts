import { expect, test } from 'bun:test'
import { addWire, parseProject } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { dropWire, referenceRobot, setSlot } from './fixtures'
import { validate } from './validate'

const node = (id: string, device: string, x: number, y: number, extra: Partial<ProjectNode> = {}): ProjectNode =>
  ({ id, device, x, y, rotation: 0, ...extra })
const withNodes = (p: Project, ...nodes: ProjectNode[]): Project => ({ ...p, nodes: [...p.nodes, ...nodes] })
const wire = (p: Project, a: PortRef, b: PortRef, paired = false) => addWire(p, a, b, paired)
const about = (p: Project, id: string) => validate(p).filter(f => f.nodeIds.includes(id))

/** Reference robot plus a Through Bore Encoder with only its ABS signal on DIO 1. */
const encBench = () => wire(withNodes(referenceRobot(), node('enc', 'through_bore_encoder', 100, 0)), ['enc', 'abs'], ['rio', 'io1'])
const threeWire = (p: Project, ch = 1) => wire(wire(p, ['enc', 'pos'], ['rio', `io${ch}_3v3`]), ['enc', 'neg'], ['rio', `io${ch}_gnd`])

test('an encoder wired 3-wire to a Systemcore Smart I/O header is clean, on its own channel or another', () => {
  expect(validate(threeWire(encBench()))).toEqual([])
  expect(validate(threeWire(encBench(), 4))).toEqual([])
})

test('an encoder with its signal on an I/O pin but no supply is an error naming the supply pins', () => {
  const f = about(encBench(), 'enc')
  expect(f.map(x => [x.severity, x.rule])).toEqual([['error', 'iyi-uygulama']])
  expect(f[0]!.message).toContain('3.3V')
  expect(f[0]!.message).toContain('GND')
  // +V wired, GND left off: still not supplied.
  expect(about(wire(encBench(), ['enc', 'pos'], ['rio', 'io1_3v3']), 'enc').map(x => x.rule)).toEqual(['iyi-uygulama'])
})

test('an encoder powered from a VRM 5V output is clean', () => {
  let p = withNodes(encBench(), node('vrm', 'vrm', 120, 0))
  p = setSlot(p, 'pdh', 'ch02', 20)
  p = wire(wire(p, ['pdh', 'ch02_pos'], ['vrm', 'pos'], true), ['vrm', 'out_5v_2a_pos'], ['enc', 'pos'], true)
  expect(validate(p)).toEqual([])
})

test('a device that is not a low-current 5V sensor on a 3.3V pin is an error', () => {
  let p = withNodes(referenceRobot(), node('ll', 'limelight_4', 100, 0))
  p = wire(wire(p, ['ll', 'pos'], ['rio', 'io2_3v3']), ['ll', 'neg'], ['rio', 'io2_gnd'])
  p = wire(p, ['ll', 'ethernet'], ['radio', 'aux1'])
  const f = about(p, 'll')
  expect(f.map(x => [x.severity, x.rule])).toEqual([['error', 'iyi-uygulama']])
  expect(f[0]!.message).toContain('3,3V')
})

test('a jumper from a 3.3V pin to a DIO GND pin is a short', () => {
  const p = wire(referenceRobot(), ['rio', 'io5_3v3'], ['rio', 'io5_gnd'])
  expect(validate(p).some(x => x.message.includes('kısa devre'))).toBe(true)
})

// RSL: WPILib wires roboRIO S -> Lb, GND -> N, La-Lb jumpered (R709 C).
test('an RSL without the La-Lb jumper gets one R709 finding about the jumper', () => {
  const f = validate(dropWire(referenceRobot(), ['rsl', 'la'], ['rsl', 'lb']))
  expect(f.map(x => x.rule)).toEqual(['R709 (2026)'])
  expect(f[0]!.message).toContain('La')
  expect(f[0]!.message).toContain('Lb')
  expect(f[0]!.message).toContain('köprü')
})

test('an RSL whose GND lead is missing says to connect GND to N', () => {
  const f = validate(dropWire(referenceRobot(), ['rio', 'rsl_gnd'], ['rsl', 'n']))
  expect(f.map(x => x.rule)).toEqual(['R709 (2026)'])
  expect(f[0]!.message).toContain('- ucunu')
  expect(f[0]!.message).toContain('N')
})

test('an RSL whose S lead is missing says to connect S to Lb; S on La with the jumper is fine', () => {
  const p = dropWire(referenceRobot(), ['rio', 'rsl_s'], ['rsl', 'lb'])
  const f = validate(p)
  expect(f.map(x => x.rule)).toEqual(['R709 (2026)'])
  expect(f[0]!.message).toContain('S')
  expect(f[0]!.message).toContain('Lb')
  expect(validate(wire(p, ['rio', 'rsl_s'], ['rsl', 'la']))).toEqual([])
})

test('an RSL fed from something other than the roboRIO RSL port is an error', () => {
  let p = dropWire(dropWire(referenceRobot(), ['rio', 'rsl_s'], ['rsl', 'lb']), ['rio', 'rsl_gnd'], ['rsl', 'n'])
  p = wire(wire(p, ['rio', 'io0'], ['rsl', 'lb']), ['rio', 'io1'], ['rsl', 'n'])
  const f = validate(p).filter(x => x.rule === 'R709 (2026)')
  expect(f.some(x => x.message.includes('yalnız Systemcore'))).toBe(true)
})

/** Reference robot plus a Limelight on PDH ch22 (10A) and radio AUX1. */
const llBench = () => {
  let p = setSlot(withNodes(referenceRobot(), node('ll', 'limelight_4', 100, 0)), 'pdh', 'ch22', 10)
  p = wire(p, ['pdh', 'ch22_pos'], ['ll', 'pos'], true)
  return wire(p, ['ll', 'ethernet'], ['radio', 'aux1'])
}

test('a Limelight on a PDH channel and the radio AUX port is clean; unplugged Ethernet is an error', () => {
  expect(validate(llBench())).toEqual([])
  const f = validate(dropWire(llBench(), ['ll', 'ethernet'], ['radio', 'aux1']))
  expect(f.map(x => [x.severity, x.rule, x.nodeIds[0]])).toEqual([['error', 'iyi-uygulama', 'll']])
  expect(f[0]!.message).toContain('Ethernet')
})

test('a Limelight reaching the radio through a network switch is clean', () => {
  let p = dropWire(llBench(), ['ll', 'ethernet'], ['radio', 'aux1'])
  p = setSlot(withNodes(p, node('sw', 'network_switch', 120, 0)), 'pdh', 'ch23', 10)
  p = wire(p, ['pdh', 'ch23_pos'], ['sw', 'pos'], true)
  p = wire(wire(p, ['sw', 'eth1'], ['radio', 'aux2']), ['sw', 'eth2'], ['ll', 'ethernet'])
  expect(validate(p)).toEqual([])
  // The switch itself cut off from the radio: both the switch and the camera are reported.
  const q = dropWire(p, ['sw', 'eth1'], ['radio', 'aux2'])
  expect(validate(q).filter(x => x.message.includes('Ethernet')).flatMap(x => x.nodeIds).sort()).toEqual(['ll', 'sw'])
})

test('the roboRIO Ethernet must go straight to the radio RIO port (R703)', () => {
  const p = dropWire(referenceRobot(), ['rio', 'ethernet'], ['radio', 'rio'])
  expect(validate(p).map(x => x.rule)).toEqual(['R703 (2026)'])
  expect(validate(wire(p, ['rio', 'ethernet'], ['radio', 'aux1'])).map(x => x.rule)).toEqual(['R703 (2026)'])
})

test('a project saved before 3-wire DIO still loads; its signal-only encoder gets the new finding', () => {
  const saved = {
    version: 1,
    name: 'Eski proje',
    ruleset: '2026',
    nodes: [
      { id: 'rio', device: 'roborio', x: 0, y: 0, rotation: 0 },
      { id: 'enc', device: 'through_bore_encoder', x: 30, y: 0, rotation: 0 },
    ],
    wires: [{ id: 'w1', from: ['enc', 'abs'], to: ['rio', 'dio0'], awg: 22, color: 'white', waypoints: [] }],
  }
  const p = parseProject(JSON.parse(JSON.stringify(saved)))
  expect(p.wires).toHaveLength(1)
  expect(validate(p).some(f => f.nodeIds.includes('enc') && f.message.includes('5V'))).toBe(true)
})

test('an RSL whose La-Lb jumper and S lead go through a WAGO is fine', () => {
  let p = dropWire(dropWire(referenceRobot(), ['rsl', 'la'], ['rsl', 'lb']), ['rio', 'rsl_s'], ['rsl', 'lb'])
  p = withNodes(p, node('w', 'wago', 100, 0))
  p = wire(wire(wire(p, ['rio', 'rsl_s'], ['w', 'p1']), ['rsl', 'la'], ['w', 'p2']), ['rsl', 'lb'], ['w', 'p3'])
  expect(validate(p)).toEqual([])
})
