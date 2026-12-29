import { expect, test } from 'bun:test'
import { baseRobot } from '../catalog/testProject'
import { buildGuide } from '../guide'
import { addWire, parseProject } from '../project'
import type { PortRef, Project, ProjectNode } from '../project'
import { suggestFuses } from './fuses'
import { validate } from './validate'

const add = (p: Project, id: string, device: string, x: number, extra: Partial<ProjectNode> = {}): Project =>
  ({ ...p, nodes: [...p.nodes, { id, device, x, y: 70, rotation: 0, ...extra }] })
const wire = (p: Project, a: PortRef, b: PortRef, paired = false): Project => {
  const next = addWire(p, a, b, paired)
  if (next === p) throw new Error(`refused: ${a.join('.')} -> ${b.join('.')}`)
  return next
}
const cut = (p: Project, id: string, port: string): Project =>
  ({ ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => r[0] === id && r[1] === port)) })
const patch = (p: Project, id: string, extra: Partial<ProjectNode>): Project =>
  ({ ...p, nodes: p.nodes.map(n => (n.id === id ? { ...n, ...extra } : n)) })
const rules = (p: Project) => validate(p).filter(f => f.severity === 'error').map(f => f.rule)

/** The base robot with a module between the roboRIO and the PDH on CAN, a compressor, a pressure switch and two valves. */
function airRobot(device: 'pcm' | 'ph' = 'pcm', channel = 'ch00'): Project {
  let p = add(baseRobot(true), 'mod', device, 80, { canId: 1 })
  p = add(add(add(add(p, 'comp', 'compressor', 100), 'psw', 'pressure_switch', 120), 'v1', 'solenoid_single', 130), 'v2', 'solenoid_double', 140)
  p = wire(p, ['pdh', `${channel}_pos`], ['mod', 'pos'], true)
  for (const s of ['h', 'l']) {
    p = wire(p, ['rio', `can_${s}_s0`], ['mod', `can_${s}_1`])
    p = wire(p, ['mod', `can_${s}_2`], ['pdh', `can_${s}_1`])
  }
  p = wire(p, ['mod', 'comp_pos'], ['comp', 'pos'], true)
  p = wire(wire(p, ['mod', 'psw_1'], ['psw', 'a']), ['mod', 'psw_2'], ['psw', 'b'])
  p = wire(p, ['mod', 'sol0_pos'], ['v1', 'pos'], true)
  p = wire(p, ['mod', 'sol1_pos'], ['v2', 'a_pos'], true)
  p = wire(p, ['mod', 'sol2_pos'], ['v2', 'b_pos'], true)
  return suggestFuses(p)
}

test.each(['pcm', 'ph'] as const)('a complete pneumatic system on a %s has no findings', (device) => {
  expect(validate(airRobot(device))).toEqual([])
})

test('the suggested breaker for a module is at most 20 A', () => {
  expect(airRobot().nodes.find(n => n.id === 'pdh')!.slots!.ch00).toBe(20)
})

test('a second compressor breaks R806', () => {
  expect(rules(add(airRobot(), 'comp2', 'compressor', 180))).toContain('R806 (2026)')
})

test('a compressor wired to a PD channel instead of the module breaks R505', () => {
  let p = cut(cut(airRobot(), 'comp', 'pos'), 'comp', 'neg')
  p = suggestFuses(wire(p, ['pdh', 'ch01_pos'], ['comp', 'pos'], true))
  expect(rules(p)).toContain('R505 (2026)')
})

test('compressor wires thinner than 18 AWG break R622', () => {
  const p = airRobot()
  expect(rules({ ...p, wires: p.wires.map(w => (w.to[0] === 'comp' ? { ...w, awg: 20 } : w)) })).toEqual(['R622 (2026)', 'R622 (2026)'])
})

test('a compressor without a pressure switch on its module breaks R812', () => {
  expect(rules(cut(airRobot(), 'psw', 'b'))).toEqual(['R812 (2026)'])
})

test('the pressure switch works either way round', () => {
  let p = cut(cut(airRobot(), 'psw', 'a'), 'psw', 'b')
  p = wire(wire(p, ['mod', 'psw_1'], ['psw', 'b']), ['mod', 'psw_2'], ['psw', 'a'])
  expect(validate(p)).toEqual([])
})

/** The REV sensor in place of the switch, on analog port `n` of a PH. */
const withSensor = (n: number) => {
  let p = airRobot('ph')
  p = add({ ...p, nodes: p.nodes.filter(x => x.id !== 'psw'), wires: p.wires.filter(w => w.to[0] !== 'psw') }, 'sen', 'rev_pressure_sensor', 180)
  p = wire(p, ['mod', `analog${n}`], ['sen', 'sig'])
  p = wire(p, ['mod', `analog${n}_5v`], ['sen', 'pos'])
  return wire(p, ['mod', `analog${n}_gnd`], ['sen', 'neg'])
}
test('an analog sensor on port 0 of a PH replaces the switch, on port 1 it does not', () => {
  expect(validate(withSensor(0))).toEqual([])
  expect(rules(withSensor(1))).toEqual(['R812 (2026)'])
})

test('an analog sensor without its 5 V lead is reported', () => {
  const found = validate(cut(withSensor(0), 'sen', 'pos')).filter(f => f.nodeIds.includes('sen'))
  expect(found.map(f => f.severity)).toContain('error')
})

test('a valve coil that is not on one numbered channel pair breaks R505', () => {
  expect(rules(cut(airRobot(), 'v2', 'b_neg'))).toEqual(['R505 (2026)'])
  let p = cut(airRobot(), 'v1', 'neg')
  p = wire(p, ['mod', 'sol5_neg'], ['v1', 'neg'])
  expect(rules(p)).toEqual(['R505 (2026)'])
})

test('two coils on one channel break R505', () => {
  let p = add(airRobot(), 'v3', 'solenoid_single', 180)
  p = add(add(p, 'j1', 'wago', 190), 'j2', 'wago', 195)
  p = cut(cut(p, 'v1', 'pos'), 'v1', 'neg')
  for (const [j, s] of [['j1', 'pos'], ['j2', 'neg']] as const) {
    p = wire(p, ['mod', `sol0_${s}`], [j, 'p1'])
    p = wire(wire(p, [j, 'p2'], ['v1', s]), [j, 'p3'], ['v3', s])
  }
  expect(rules(p)).toEqual(['R505 (2026)'])
})

test('a 24 V valve on a module set to 12 V is reported until both agree', () => {
  const p = patch(airRobot(), 'v1', { volts: 24 })
  expect(validate(p).filter(f => f.nodeIds.includes('v1')).map(f => f.severity)).toEqual(['error'])
  const all = ['v1', 'v2', 'mod'].reduce((q, id) => patch(q, id, { volts: 24 }), p)
  expect(validate(all)).toEqual([])
})

test('valves without a compressor get a warning', () => {
  let p = airRobot()
  p = { ...p, nodes: p.nodes.filter(n => n.id !== 'comp'), wires: p.wires.filter(w => w.to[0] !== 'comp') }
  expect(validate(p).map(f => [f.severity, f.rule])).toEqual([['warning', 'R806 (2026)']])
})

test('a module that runs the compressor is alone on its breaker, one without it shares with two more', () => {
  let p = airRobot()
  p = add(p, 'vrm', 'vrm', 180)
  p = add(add(p, 'j1', 'wago', 190), 'j2', 'wago', 195)
  p = cut(cut(p, 'mod', 'pos'), 'mod', 'neg')
  for (const [j, s] of [['j1', 'pos'], ['j2', 'neg']] as const) {
    p = wire(p, ['pdh', `ch00_${s}`], [j, 'p1'])
    p = wire(wire(p, [j, 'p2'], ['mod', s]), [j, 'p3'], ['vrm', s])
  }
  expect(rules(p)).toEqual(['R621 (2026)'])
  const quiet = { ...p, nodes: p.nodes.filter(n => n.id !== 'comp'), wires: p.wires.filter(w => w.to[0] !== 'comp') }
  expect(rules(quiet)).toEqual([])
})

test('a module behind a 30 A breaker or on an MPM breaks R621', () => {
  expect(rules(patch(airRobot(), 'pdh', { slots: { ch20: 10, ch21: 10, ch00: 30 } }))).toContain('R621 (2026)')
  let p = add(airRobot(), 'mpm', 'mpm', 180)
  p = cut(cut(p, 'mod', 'pos'), 'mod', 'neg')
  p = wire(p, ['pdh', 'ch00_pos'], ['mpm', 'pos'], true)
  p = suggestFuses(wire(p, ['mpm', 'ch00_pos'], ['mod', 'pos'], true))
  expect(rules(p)).toContain('R621 (2026)')
})

test('one PDH fuse of 20 A is allowed, for a single module only', () => {
  const slots = { ch20: 10, ch21: 10, ch22: 20 }
  expect(validate(patch(airRobot('ph', 'ch22'), 'pdh', { slots }))).toEqual([])
  let p = add(baseRobot(), 'vrm', 'vrm', 180)
  p = patch(wire(p, ['pdh', 'ch22_pos'], ['vrm', 'pos'], true), 'pdh', { slots })
  expect(rules(p)).toEqual(['R620 (2026)'])
})

test('a module on a CANivore bus breaks R715', () => {
  let p = add(airRobot(), 'civ', 'canivore', 180, { termination: true })
  p = { ...p, wires: p.wires.filter(w => !(w.from[1].startsWith('can_') && [w.from[0], w.to[0]].includes('mod'))) }
  p = wire(p, ['civ', 'usb'], ['rio', 'usb0'])
  for (const s of ['h', 'l']) p = wire(p, ['civ', `can_${s}`], ['mod', `can_${s}_1`])
  expect(rules(p)).toContain('R715 (2026)')
})

test('the solenoid voltage survives saving and only 12 or 24 is accepted', () => {
  const p = patch(airRobot(), 'mod', { volts: 24 })
  expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(p)
  expect(() => parseProject({ ...p, nodes: p.nodes.map(n => ({ ...n, volts: 18 })) })).toThrow()
})

test('the guide has a pneumatics step with every air wire and the voltage setting', () => {
  const p = patch(airRobot(), 'mod', { volts: 24 })
  const step = buildGuide(p).find(s => s.id === 'pneumatics')!
  expect(step.wireIds.length).toBe(10)
  expect(step.items.some(i => !i.wire && i.text.includes('24V'))).toBe(true)
})
