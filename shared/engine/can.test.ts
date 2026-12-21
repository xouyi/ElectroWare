import { expect, test } from 'bun:test'
import { addWire } from '../project'
import type { PortRef, Project } from '../project'
import { dropWire, referenceRobot } from './fixtures'
import { buildNets } from './nets'
import { canRules } from './rules/can'
import { validate } from './validate'

/** CAN rules only, so unpowered test devices do not add power findings. */
const can = (p: Project) => canRules.flatMap(r => r({ project: p, nets: buildNets(p), feeds: [] }))
const add = (p: Project, ...nodes: [string, string][]): Project =>
  ({ ...p, nodes: [...p.nodes, ...nodes.map(([id, device], i) => ({ id, device, x: 100 + i * 10, y: 60, rotation: 0 as const, canId: 20 + i }))] })
const wire = (p: Project, a: PortRef, b: PortRef) => addWire(p, a, b, false)

test('reference robot has no CAN findings', () => { expect(can(referenceRobot())).toEqual([]) })

test('project with no wire on the controller CAN ports reports nothing', () => {
  const p = referenceRobot()
  const bare = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => /^can_/.test(r[1]))) }
  expect(can(bare)).toEqual([])
})

test('device missing from the chain is an error naming that device', () => {
  // Cut sm1 off the splices; the PDH hangs behind it and drops off the bus too.
  let p = referenceRobot()
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) p = dropWire(p, [w, 'p3'], ['sm1', `can_${s}_1`])
  const f = can(p)
  expect(f.filter(x => x.nodeIds.includes('sm1'))).toHaveLength(1)
  expect(f.filter(x => x.nodeIds.includes('sm1'))[0]!.severity).toBe('error')
  expect(f.filter(x => x.nodeIds.includes('pdh') && x.severity === 'error').length).toBeGreaterThan(0)
  expect(f.some(x => x.nodeIds.includes('kr1'))).toBe(false)
})

test('swapped H and L is an error', () => {
  const p = wire(dropWire(referenceRobot(), ['wh', 'p2'], ['kr1', 'can_h']), ['wh', 'p2'], ['kr1', 'can_l'])
  const f = can(p)
  expect(f.some(x => x.severity === 'error' && x.nodeIds.includes('kr1') && x.nodeIds.includes('wh'))).toBe(true)
})

test('PDH termination switched off leaves one terminator: error', () => {
  const p = referenceRobot()
  const f = can({ ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) })
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('error')
  expect(f[0]!.nodeIds).toEqual(['rio'])
})

test('adding a terminator part to a terminated bus: error (three terminators)', () => {
  let p = add(referenceRobot(), ['t1', 'can_terminator'])
  p = wire(wire(p, ['pdh', 'can_h_2'], ['t1', 'can_h']), ['pdh', 'can_l_2'], ['t1', 'can_l'])
  const f = can(p)
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('error')
  expect(f[0]!.nodeIds.sort()).toEqual(['pdh', 'rio', 't1'])
})

test('a mid-chain splice with a single-device stub is not a star', () => {
  // rio -> pdh -> wago(stub kr1) -> sm1 -> pg1: arms {rio, pdh}, {kr1}, {sm1, pg1}.
  let p = referenceRobot()
  p = { ...p, wires: p.wires.filter(w => ![w.from, w.to].some(r => /^can_/.test(r[1]) || r[0] === 'wh' || r[0] === 'wl')) }
  p = add(p, ['pg1', 'pigeon2'])
  for (const [w, s] of [['wh', 'h'], ['wl', 'l']] as const) {
    p = wire(p, ['rio', `can_${s}`], ['pdh', `can_${s}_1`])
    p = wire(p, ['pdh', `can_${s}_2`], [w, 'p1'])
    p = wire(p, [w, 'p2'], ['kr1', `can_${s}`])
    p = wire(p, [w, 'p3'], ['sm1', `can_${s}_1`])
    p = wire(p, ['sm1', `can_${s}_2`], ['pg1', `can_${s}_1`])
  }
  p = { ...p, nodes: p.nodes.map(n => (n.id === 'pdh' ? { ...n, termination: false } : n)) }
  p = add(p, ['t1', 'can_terminator'])
  p = wire(wire(p, ['pg1', 'can_h_2'], ['t1', 'can_h']), ['pg1', 'can_l_2'], ['t1', 'can_l'])
  expect(can(p)).toEqual([])
})

test('branching the bus into two multi-device arms at a wago is a warning', () => {
  // sm1 -> wx -> {pdh -> pg3, pg1 -> pg2}: two downstream arms of two devices each.
  let p = add(referenceRobot(), ['pg1', 'pigeon2'], ['pg2', 'pigeon2'], ['pg3', 'pigeon2'], ['wxh', 'wago'], ['wxl', 'wago'])
  for (const [w, s] of [['wxh', 'h'], ['wxl', 'l']] as const) {
    p = dropWire(p, ['sm1', `can_${s}_2`], ['pdh', `can_${s}_1`])
    p = wire(p, ['sm1', `can_${s}_2`], [w, 'p1'])
    p = wire(p, [w, 'p2'], ['pdh', `can_${s}_1`])
    p = wire(p, [w, 'p3'], ['pg1', `can_${s}_1`])
    p = wire(p, ['pg1', `can_${s}_2`], ['pg2', `can_${s}_1`])
    p = wire(p, ['pdh', `can_${s}_2`], ['pg3', `can_${s}_1`])
  }
  const f = can(p)
  expect(f).toHaveLength(1)
  expect(f[0]!.severity).toBe('warning')
  expect(f[0]!.nodeIds).toEqual(['wxh'])
})

test('duplicate CAN id among the same device type is a warning', () => {
  const p = referenceRobot()
  const two = add(p, ['kr2', 'kraken_x60'])
  const f = can({ ...two, nodes: two.nodes.map(n => (n.id === 'kr2' ? { ...n, canId: 10 } : n)) }).filter(x => x.severity === 'warning')
  expect(f).toHaveLength(1)
  expect(f[0]!.nodeIds.sort()).toEqual(['kr1', 'kr2'])
})

test('validate still returns nothing for the reference robot', () => { expect(validate(referenceRobot())).toEqual([]) })
