import { expect, test } from 'bun:test'
import { baseRobot } from '../catalog/testProject'
import { buildGuide } from '../guide'
import { addWire } from '../project'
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
const rules = (p: Project) => validate(p).filter(f => f.severity === 'error').map(f => f.rule)

const onRio = (p: Project, id: string, n: number) => {
  p = wire(add(p, id, 'servo', 100 + 10 * n), ['rio', `pwm${n}`], [id, 'sig'])
  return wire(wire(p, ['rio', `pwm${n}_6v`], [id, 'pos']), ['rio', `pwm${n}_gnd`], [id, 'neg'])
}
const onModule = (p: Project, id: string, mod: string, n: number) => {
  p = wire(add(p, id, 'servo', 100 + 10 * n), [mod, `servo${n}`], [id, 'sig'])
  return wire(p, [mod, `servo${n}_pos`], [id, 'pos'], true)
}
const hubRobot = () => {
  let p = add(baseRobot(true), 'hub', 'servo_hub', 80, { canId: 3 })
  p = wire(p, ['pdh', 'ch00_pos'], ['hub', 'pos'], true)
  for (const s of ['h', 'l']) p = wire(wire(p, ['rio', `can_${s}`], ['hub', `can_${s}_1`]), ['hub', `can_${s}_2`], ['pdh', `can_${s}_1`])
  return suggestFuses(onModule(onModule(p, 's1', 'hub', 0), 's2', 'hub', 1))
}
const spmRobot = () => {
  let p = wire(add(baseRobot(), 'spm', 'servo_power_module', 80), ['pdh', 'ch00_pos'], ['spm', 'pos'], true)
  p = wire(wire(p, ['rio', 'pwm0'], ['spm', 'in0']), ['rio', 'pwm0_gnd'], ['spm', 'in0_gnd'])
  return suggestFuses(onModule(p, 's1', 'spm', 0))
}

test('a servo on a roboRIO PWM header, a Servo Hub and a Servo Power Module has no findings', () => {
  expect(validate(onRio(baseRobot(), 's1', 0))).toEqual([])
  expect(validate(hubRobot())).toEqual([])
  expect(validate(spmRobot())).toEqual([])
})

test('servo power from a VRM output breaks R506', () => {
  let p = cut(cut(onRio(baseRobot(), 's1', 0), 's1', 'pos'), 's1', 'neg')
  p = wire(add(p, 'vrm', 'vrm', 80), ['pdh', 'ch22_pos'], ['vrm', 'pos'], true)
  p = suggestFuses(wire(p, ['vrm', 'out_5v_2a_pos'], ['s1', 'pos'], true))
  expect(rules(p)).toEqual(['R506'])
})

test('an unwired servo and one without its signal lead are reported', () => {
  expect(rules(add(baseRobot(), 's1', 'servo', 100))).toEqual(['R506'])
  const found = validate(cut(onRio(baseRobot(), 's1', 0), 's1', 'sig'))
  expect(found.map(f => [f.severity, f.nodeIds[0]])).toEqual([['error', 's1']])
})

test('signal and power of a servo come from the same module channel', () => {
  let p = cut(hubRobot(), 's2', 'sig')
  p = wire(p, ['hub', 'servo4'], ['s2', 'sig'])
  expect(rules(p).length).toBe(1)
})

test('two servos on the roboRIO can pass its 2.2 A limit', () => {
  const p = onRio(onRio(baseRobot(), 's1', 0), 's2', 1)
  expect(validate(p).map(f => [f.severity, f.nodeIds])).toEqual([['warning', ['s1', 's2', 'rio']]])
})

test('a Servo Power Module channel needs its PWM input from the controller (R712)', () => {
  expect(rules(cut(spmRobot(), 'spm', 'in0'))).toEqual(['R712'])
})

test('a Servo Hub shares its breaker with nothing and takes at most 20 A (R621)', () => {
  const p = hubRobot()
  expect(p.nodes.find(n => n.id === 'pdh')!.slots!.ch00).toBe(20)
  expect(rules({ ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, slots: { ...n.slots, ch00: 30 } } : n)) })).toContain('R621')
})

test('servo wires get their own guide step', () => {
  expect(buildGuide(hubRobot()).find(s => s.id === 'servos')!.wireIds.length).toBe(6)
  expect(buildGuide(spmRobot()).find(s => s.id === 'servos')!.wireIds.length).toBe(5)
})

test('a 2027 project that still has a roboRIO is told about the headers a roboRIO has', () => {
  const text = (p: Project) => validate({ ...p, ruleset: '2027' }).map(f => f.message).join('\n')
  expect(text(cut(spmRobot(), 'spm', 'in0'))).toContain('roboRIO PWM')
  expect(text(add(baseRobot(), 's1', 'servo', 100))).toContain('roboRIO PWM')
})
